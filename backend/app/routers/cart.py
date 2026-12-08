from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from typing import List, Optional, Tuple
from datetime import datetime
from sqlalchemy import and_
from sqlalchemy.orm import Session
from app.routers.auth import verify_token
from app.routers.products import _normalize_image_url
from app.database import get_db
from app.models import Product, CartItem as CartItemModel

router = APIRouter()

PROMO_CODES = {
    "SAVE10": {"type": "percent", "value": 0.10, "description": "10% off your order"},
    "WELCOME15": {"type": "percent", "value": 0.15, "description": "15% off your order"},
    "FREESHIP": {"type": "freeship", "value": 0.0, "description": "Free shipping on any order"},
}


FREE_SHIPPING_THRESHOLD = 499.0
STANDARD_SHIPPING_FEE = 49.0


def calculate_order_totals(
    subtotal: float,
    promo_code: Optional[str] = None,
) -> Tuple[float, Optional[str], float, float, float]:
    """Calculate (discount, normalized_code, tax, shipping, total) in INR consistently for cart and orders."""
    clean_subtotal = round(max(subtotal, 0.0), 2)
    normalized_code = promo_code.strip().upper() if promo_code and promo_code.strip() else None

    discount = 0.0
    free_shipping_promo = False
    if normalized_code:
        promo = PROMO_CODES.get(normalized_code)
        if not promo:
            raise HTTPException(status_code=400, detail=f"Invalid promo code: {normalized_code}")
        if promo["type"] == "percent":
            discount = round(clean_subtotal * promo["value"], 2)
        elif promo["type"] == "freeship":
            free_shipping_promo = True

    discounted_subtotal = round(max(clean_subtotal - discount, 0.0), 2)
    tax = round(discounted_subtotal * 0.08, 2)
    if clean_subtotal <= 0 or discounted_subtotal >= FREE_SHIPPING_THRESHOLD or free_shipping_promo:
        shipping = 0.0
    else:
        shipping = STANDARD_SHIPPING_FEE
    total = round(discounted_subtotal + tax + shipping, 2)
    return discount, normalized_code, tax, shipping, total


# Pydantic models
class CartItem(BaseModel):
    product_id: str
    name: str
    price: float
    quantity: int
    subtotal: float
    image_url: Optional[str] = None
    stock: Optional[int] = None


class CartResponse(BaseModel):
    items: List[CartItem]
    total_items: int
    subtotal: float
    tax: float
    shipping: float
    total: float


class AddToCartRequest(BaseModel):
    product_id: str
    quantity: int = 1


class UpdateCartItemRequest(BaseModel):
    quantity: int


class PromoValidateRequest(BaseModel):
    code: str


def _build_cart_response(db: Session, user_id: str, request: Request) -> CartResponse:
    db_items = (
        db.query(CartItemModel)
        .filter(CartItemModel.user_id == user_id)
        .order_by(CartItemModel.created_at.asc())
        .all()
    )

    product_ids = [item.product_id for item in db_items]
    products_map = {}
    if product_ids:
        products = db.query(Product).filter(Product.id.in_(product_ids)).all()
        products_map = {p.id: p for p in products}

    response_items: List[CartItem] = []
    dirty = False
    for item in db_items:
        product = products_map.get(item.product_id)
        if not product:
            # Product was deleted; prune stale cart item
            db.delete(item)
            dirty = True
            continue

        unit_price = round(float(product.price), 2)
        item_subtotal = round(unit_price * item.quantity, 2)
        if item.price != unit_price or item.subtotal != item_subtotal or item.name != product.name:
            item.price = unit_price
            item.subtotal = item_subtotal
            item.name = product.name
            item.image_url = product.image_url
            dirty = True

        response_items.append(
            CartItem(
                product_id=item.product_id,
                name=product.name,
                price=unit_price,
                quantity=item.quantity,
                subtotal=item_subtotal,
                image_url=_normalize_image_url(product.image_url, request),
                stock=product.stock,
            )
        )

    if dirty:
        db.commit()

    total_items = sum(i.quantity for i in response_items)
    subtotal = round(sum(i.subtotal for i in response_items), 2)
    _, _, tax, shipping, total = calculate_order_totals(subtotal)

    return CartResponse(
        items=response_items,
        total_items=total_items,
        subtotal=subtotal,
        tax=tax,
        shipping=shipping,
        total=total,
    )


@router.get("/", response_model=CartResponse)
async def get_cart(
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Get user's shopping cart"""
    return _build_cart_response(db, current_user_id, request)


@router.get("/count")
async def get_cart_count(
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Get total quantity of items in user's cart"""
    items = db.query(CartItemModel).filter(CartItemModel.user_id == current_user_id).all()
    return {"count": sum(item.quantity for item in items)}


@router.post("/validate-promo")
async def validate_promo_code(
    payload: PromoValidateRequest,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Validate a promo code against the user's current cart."""
    items = db.query(CartItemModel).filter(CartItemModel.user_id == current_user_id).all()
    subtotal = round(sum(item.subtotal for item in items), 2)
    discount, code, tax, shipping, total = calculate_order_totals(subtotal, payload.code)
    promo_info = PROMO_CODES[code]
    return {
        "valid": True,
        "promo_code": code,
        "description": promo_info["description"],
        "subtotal": subtotal,
        "discount": discount,
        "tax": tax,
        "shipping": shipping,
        "total": total,
    }


@router.post("/add", response_model=CartResponse)
async def add_to_cart(
    payload: AddToCartRequest,
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Add item to cart with stock validation"""
    if payload.quantity <= 0:
        raise HTTPException(status_code=400, detail="Quantity must be at least 1")

    product = db.query(Product).filter(Product.id == payload.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    if (product.stock or 0) <= 0:
        raise HTTPException(status_code=400, detail="Product is out of stock")

    existing_item = (
        db.query(CartItemModel)
        .filter(
            and_(
                CartItemModel.user_id == current_user_id,
                CartItemModel.product_id == payload.product_id,
            )
        )
        .first()
    )

    new_quantity = (existing_item.quantity if existing_item else 0) + payload.quantity
    if new_quantity > product.stock:
        raise HTTPException(
            status_code=400,
            detail=f"Only {product.stock} units of '{product.name}' available in stock",
        )

    unit_price = round(float(product.price), 2)
    now = datetime.utcnow()

    if existing_item:
        existing_item.quantity = new_quantity
        existing_item.price = unit_price
        existing_item.subtotal = round(unit_price * new_quantity, 2)
        existing_item.name = product.name
        existing_item.image_url = product.image_url
        existing_item.updated_at = now
    else:
        db.add(
            CartItemModel(
                user_id=current_user_id,
                product_id=product.id,
                name=product.name,
                price=unit_price,
                quantity=payload.quantity,
                subtotal=round(unit_price * payload.quantity, 2),
                image_url=product.image_url,
                created_at=now,
                updated_at=now,
            )
        )

    db.commit()
    return _build_cart_response(db, current_user_id, request)


@router.delete("/items/{product_id}")
async def remove_cart_item(
    product_id: str,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Remove item from cart"""
    item = (
        db.query(CartItemModel)
        .filter(
            and_(
                CartItemModel.user_id == current_user_id,
                CartItemModel.product_id == product_id,
            )
        )
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Item not found in cart")

    db.delete(item)
    db.commit()
    return {"message": "Item removed"}


@router.put("/items/{product_id}", response_model=CartResponse)
async def update_cart_item(
    product_id: str,
    payload: UpdateCartItemRequest,
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Update cart item quantity"""
    if payload.quantity < 0:
        raise HTTPException(status_code=400, detail="Quantity cannot be negative")

    existing_item = (
        db.query(CartItemModel)
        .filter(
            and_(
                CartItemModel.user_id == current_user_id,
                CartItemModel.product_id == product_id,
            )
        )
        .first()
    )
    if not existing_item:
        raise HTTPException(status_code=404, detail="Item not found in cart")

    if payload.quantity == 0:
        db.delete(existing_item)
        db.commit()
        return _build_cart_response(db, current_user_id, request)

    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        db.delete(existing_item)
        db.commit()
        raise HTTPException(status_code=404, detail="Product no longer exists")

    if payload.quantity > (product.stock or 0):
        raise HTTPException(
            status_code=400,
            detail=f"Only {product.stock} units of '{product.name}' available in stock",
        )

    unit_price = round(float(product.price), 2)
    existing_item.quantity = payload.quantity
    existing_item.price = unit_price
    existing_item.subtotal = round(unit_price * payload.quantity, 2)
    existing_item.name = product.name
    existing_item.image_url = product.image_url
    existing_item.updated_at = datetime.utcnow()

    db.commit()
    return _build_cart_response(db, current_user_id, request)


@router.delete("/")
async def clear_cart(
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Clear user's shopping cart"""
    db.query(CartItemModel).filter(CartItemModel.user_id == current_user_id).delete()
    db.commit()
    return {"message": "Cart cleared"}

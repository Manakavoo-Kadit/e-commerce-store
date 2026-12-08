from fastapi import APIRouter, HTTPException, Depends, Request, Query
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime, timedelta
import uuid
from app.routers.auth import verify_token
from app.routers.cart import calculate_order_totals
from app.routers.products import _normalize_image_url
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import (
    Order as OrderModel,
    OrderItem as OrderItemModel,
    CartItem as CartItemModel,
    Product as ProductModel,
)

router = APIRouter()


# Pydantic models
class OrderItem(BaseModel):
    product_id: str
    name: str
    price: float
    quantity: int
    subtotal: float
    image_url: Optional[str] = None


class ShippingAddress(BaseModel):
    first_name: str
    last_name: str
    address: str
    city: str
    state: str
    zip_code: str
    country: str = "USA"
    phone: str


class Order(BaseModel):
    id: str
    user_id: str
    items: List[OrderItem]
    shipping_address: Optional[ShippingAddress] = None
    subtotal: float
    discount: float = 0.0
    promo_code: Optional[str] = None
    tax: float
    shipping: float
    total: float
    payment_method: str = "credit_card"
    status: str
    notes: Optional[str] = None
    return_reason: Optional[str] = None
    return_requested_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class ReturnOrderRequest(BaseModel):
    reason: str


class CreateOrderRequest(BaseModel):
    shipping_address: ShippingAddress
    payment_method: str = "credit_card"
    promo_code: Optional[str] = None


class OrderList(BaseModel):
    orders: List[Order]
    total: int


def _generate_order_id() -> str:
    return f"ORD-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"


def _to_order_schema(db_order: OrderModel, order_items: List[OrderItemModel], request: Request) -> Order:
    items = [
        OrderItem(
            product_id=item.product_id,
            name=item.name,
            price=item.price,
            quantity=item.quantity,
            subtotal=item.subtotal,
            image_url=_normalize_image_url(item.image_url, request),
        )
        for item in order_items
    ]

    shipping_address = None
    if isinstance(db_order.shipping_address, dict):
        try:
            shipping_address = ShippingAddress(**db_order.shipping_address)
        except Exception:
            shipping_address = None

    return Order(
        id=db_order.id,
        user_id=db_order.user_id,
        items=items,
        shipping_address=shipping_address,
        subtotal=db_order.subtotal,
        discount=float(getattr(db_order, "discount", 0.0) or 0.0),
        promo_code=getattr(db_order, "promo_code", None),
        tax=db_order.tax,
        shipping=db_order.shipping,
        total=db_order.total,
        payment_method=getattr(db_order, "payment_method", None) or "credit_card",
        status=db_order.status,
        notes=getattr(db_order, "notes", None),
        return_reason=getattr(db_order, "return_reason", None),
        return_requested_at=getattr(db_order, "return_requested_at", None),
        created_at=db_order.created_at,
        updated_at=db_order.updated_at,
    )


@router.post("/", response_model=Order)
async def create_order(
    payload: CreateOrderRequest,
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Create a new order from user's persistent cart with atomic stock checks and deduction."""
    try:
        cart_rows = (
            db.query(CartItemModel)
            .filter(CartItemModel.user_id == current_user_id)
            .all()
        )
        if not cart_rows:
            raise HTTPException(status_code=400, detail="Cart is empty")

        order_items_to_create: List[OrderItem] = []
        for cart_row in cart_rows:
            product = db.query(ProductModel).filter(ProductModel.id == cart_row.product_id).first()
            if not product:
                raise HTTPException(
                    status_code=400,
                    detail=f"Product '{cart_row.name}' is no longer available",
                )
            if (product.stock or 0) < cart_row.quantity:
                raise HTTPException(
                    status_code=400,
                    detail=f"Insufficient stock for '{product.name}' (available: {product.stock})",
                )

            # Decrement stock
            product.stock -= cart_row.quantity
            product.updated_at = datetime.utcnow()

            unit_price = round(float(product.price), 2)
            item_subtotal = round(unit_price * cart_row.quantity, 2)
            order_items_to_create.append(
                OrderItem(
                    product_id=product.id,
                    name=product.name,
                    price=unit_price,
                    quantity=cart_row.quantity,
                    subtotal=item_subtotal,
                    image_url=_normalize_image_url(product.image_url, request),
                )
            )

        subtotal = round(sum(i.subtotal for i in order_items_to_create), 2)
        discount, promo_code, tax, shipping, total = calculate_order_totals(subtotal, payload.promo_code)

        order_id = _generate_order_id()
        now = datetime.utcnow()

        db_order = OrderModel(
            id=order_id,
            user_id=current_user_id,
            status="pending",
            subtotal=subtotal,
            discount=discount,
            promo_code=promo_code,
            tax=tax,
            shipping=shipping,
            total=total,
            payment_method=payload.payment_method or "credit_card",
            shipping_address=payload.shipping_address.dict(),
            created_at=now,
            updated_at=now,
        )
        db.add(db_order)
        db.flush()

        db_order_items = []
        for item in order_items_to_create:
            # Store raw product.image_url or normalized URL consistently
            db_item = OrderItemModel(
                order_id=order_id,
                product_id=item.product_id,
                name=item.name,
                price=item.price,
                quantity=item.quantity,
                subtotal=item.subtotal,
                image_url=item.image_url,
            )
            db.add(db_item)
            db_order_items.append(db_item)

        # Clear user's cart
        db.query(CartItemModel).filter(CartItemModel.user_id == current_user_id).delete()

        db.commit()
        db.refresh(db_order)

        return _to_order_schema(db_order, db_order_items, request)
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/", response_model=OrderList)
def get_user_orders(
    request: Request,
    current_user_id: str = Depends(verify_token),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Get user's order history (newest first)"""
    try:
        base_query = (
            db.query(OrderModel)
            .filter(OrderModel.user_id == current_user_id)
            .order_by(OrderModel.created_at.desc())
        )
        total = base_query.count()
        offset = (page - 1) * limit
        db_orders = base_query.offset(offset).limit(limit).all()

        order_ids = [o.id for o in db_orders]
        items_by_order = {}
        if order_ids:
            all_items = db.query(OrderItemModel).filter(OrderItemModel.order_id.in_(order_ids)).all()
            for item in all_items:
                items_by_order.setdefault(item.order_id, []).append(item)

        orders = [_to_order_schema(o, items_by_order.get(o.id, []), request) for o in db_orders]
        return OrderList(orders=orders, total=total)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{order_id}", response_model=Order)
async def get_order(
    order_id: str,
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Get specific order details"""
    try:
        db_order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
        if not db_order:
            raise HTTPException(status_code=404, detail="Order not found")

        if db_order.user_id != current_user_id:
            raise HTTPException(status_code=403, detail="Access denied")

        order_items = db.query(OrderItemModel).filter(OrderItemModel.order_id == order_id).all()
        return _to_order_schema(db_order, order_items, request)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{order_id}/tracking")
async def get_order_tracking(
    order_id: str,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Get dynamic order tracking timeline based on real database order status."""
    try:
        db_order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
        if not db_order:
            raise HTTPException(status_code=404, detail="Order not found")

        if db_order.user_id != current_user_id:
            raise HTTPException(status_code=403, detail="Access denied")

        created = db_order.created_at or datetime.utcnow()
        updated = db_order.updated_at or created
        estimated_delivery = (created + timedelta(days=5)).strftime("%Y-%m-%d")

        updates = [
            {
                "timestamp": created.isoformat(),
                "status": "Order placed",
                "description": "Your order has been received and confirmed.",
                "completed": True,
            }
        ]

        status = (db_order.status or "pending").lower()
        if status == "cancelled":
            updates.append(
                {
                    "timestamp": updated.isoformat(),
                    "status": "Cancelled",
                    "description": "This order was cancelled and inventory has been restocked.",
                    "completed": True,
                }
            )
            estimated_delivery = "Cancelled"
        elif status in ("return_requested", "returned"):
            updates.extend([
                {
                    "timestamp": created.isoformat(),
                    "status": "Delivered",
                    "description": "Package was delivered.",
                    "completed": True,
                },
                {
                    "timestamp": updated.isoformat(),
                    "status": "Return Requested" if status == "return_requested" else "Returned",
                    "description": (
                        "Return request received; pickup will be scheduled."
                        if status == "return_requested"
                        else "Item returned and refund processed."
                    ),
                    "completed": True,
                },
            ])
            estimated_delivery = "Return in progress" if status == "return_requested" else "Returned"
        else:
            stage_order = ["pending", "processing", "shipped", "delivered"]
            current_idx = stage_order.index(status) if status in stage_order else 0
            updates.append(
                {
                    "timestamp": updated.isoformat() if current_idx >= 1 else None,
                    "status": "Processing",
                    "description": "We are preparing and packing your items.",
                    "completed": current_idx >= 1,
                }
            )
            updates.append(
                {
                    "timestamp": updated.isoformat() if current_idx >= 2 else None,
                    "status": "Shipped",
                    "description": "Your package is in transit with the carrier.",
                    "completed": current_idx >= 2,
                }
            )
            updates.append(
                {
                    "timestamp": updated.isoformat() if current_idx >= 3 else None,
                    "status": "Delivered",
                    "description": "Package delivered to your shipping address.",
                    "completed": current_idx >= 3,
                }
            )

        return {
            "order_id": db_order.id,
            "status": db_order.status,
            "estimated_delivery": estimated_delivery,
            "tracking_number": f"TRK-{db_order.id}",
            "updates": updates,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{order_id}/cancel", response_model=Order)
async def cancel_order(
    order_id: str,
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Allow a customer to cancel their pending/processing order and restore product stock."""
    try:
        db_order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
        if not db_order:
            raise HTTPException(status_code=404, detail="Order not found")

        if db_order.user_id != current_user_id:
            raise HTTPException(status_code=403, detail="Access denied")

        if db_order.status not in ("pending", "processing"):
            raise HTTPException(
                status_code=400,
                detail=f"Cannot cancel order with status '{db_order.status}'",
            )

        order_items = db.query(OrderItemModel).filter(OrderItemModel.order_id == order_id).all()
        for item in order_items:
            product = db.query(ProductModel).filter(ProductModel.id == item.product_id).first()
            if product:
                product.stock = (product.stock or 0) + item.quantity
                product.updated_at = datetime.utcnow()

        db_order.status = "cancelled"
        db_order.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(db_order)

        return _to_order_schema(db_order, order_items, request)
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{order_id}/return", response_model=Order)
async def request_order_return(
    order_id: str,
    payload: ReturnOrderRequest,
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Allow a customer to request a return for a delivered order."""
    reason = payload.reason.strip()
    if len(reason) < 5:
        raise HTTPException(status_code=400, detail="Please provide a return reason (min 5 characters)")

    try:
        db_order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
        if not db_order:
            raise HTTPException(status_code=404, detail="Order not found")

        if db_order.user_id != current_user_id:
            raise HTTPException(status_code=403, detail="Access denied")

        if db_order.status != "delivered":
            raise HTTPException(
                status_code=400,
                detail="Only delivered orders are eligible for return requests",
            )

        now = datetime.utcnow()
        db_order.status = "return_requested"
        db_order.return_reason = reason
        db_order.return_requested_at = now
        db_order.updated_at = now
        db.commit()
        db.refresh(db_order)

        order_items = db.query(OrderItemModel).filter(OrderItemModel.order_id == order_id).all()
        return _to_order_schema(db_order, order_items, request)
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))

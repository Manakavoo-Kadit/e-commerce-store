from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta
import uuid
from passlib.context import CryptContext
from app.routers.auth import verify_token
from app.routers.products import _normalize_image_url
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import (
    Order as OrderModel,
    OrderItem as OrderItemModel,
    Product as ProductModel,
    User as UserModel,
    CartItem as CartItemModel,
    Favorite as FavoriteModel,
    AdminAuditLog as AdminAuditLogModel,
)

router = APIRouter()

VALID_ORDER_STATUSES = {
    "pending",
    "processing",
    "shipped",
    "delivered",
    "cancelled",
    "return_requested",
    "returned",
}


def _record_audit_log(
    db: Session,
    admin_id: str,
    action: str,
    entity_type: str,
    entity_id: str,
    details: Optional[Dict[str, Any]] = None,
):
    db.add(
        AdminAuditLogModel(
            admin_id=admin_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
            created_at=datetime.utcnow(),
        )
    )


# Pydantic models
class ProductCreate(BaseModel):
    name: str
    description: str
    price: float
    mrp: Optional[float] = None
    brand: Optional[str] = None
    category: str
    image_url: str
    images: Optional[List[str]] = None
    variants: Optional[List[Dict[str, Any]]] = None
    specifications: Optional[Dict[str, Any]] = None
    tags: Optional[List[str]] = None
    warranty: Optional[str] = None
    return_policy: Optional[str] = None
    stock: int


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    mrp: Optional[float] = None
    brand: Optional[str] = None
    category: Optional[str] = None
    image_url: Optional[str] = None
    images: Optional[List[str]] = None
    variants: Optional[List[Dict[str, Any]]] = None
    specifications: Optional[Dict[str, Any]] = None
    tags: Optional[List[str]] = None
    warranty: Optional[str] = None
    return_policy: Optional[str] = None
    stock: Optional[int] = None


class OrderStatusUpdate(BaseModel):
    status: str


class OrderUpdate(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None


class AdminStats(BaseModel):
    total_products: int
    total_orders: int
    total_revenue: float
    pending_orders: int
    low_stock_products: int


def check_admin_role(user_id: str, db: Session) -> bool:
    """Check if user has admin role"""
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    return bool(user and user.role == "admin")


def _format_admin_order(order: OrderModel, db: Session, request: Request) -> dict:
    user = db.query(UserModel).filter(UserModel.id == order.user_id).first()
    order_items = db.query(OrderItemModel).filter(OrderItemModel.order_id == order.id).all()

    items_with_details = []
    for item in order_items:
        product = db.query(ProductModel).filter(ProductModel.id == item.product_id).first()
        raw_img = product.image_url if product else item.image_url
        items_with_details.append(
            {
                "product_id": item.product_id,
                "name": item.name,
                "quantity": item.quantity,
                "price": item.price,
                "subtotal": round(item.price * item.quantity, 2),
                "image_url": _normalize_image_url(raw_img, request),
            }
        )

    return {
        "id": order.id,
        "user_id": order.user_id,
        "user_email": user.email if user else "Unknown",
        "user_name": user.name if user else "Unknown User",
        "items": items_with_details,
        "total": order.total,
        "subtotal": order.subtotal,
        "discount": float(getattr(order, "discount", 0.0) or 0.0),
        "promo_code": getattr(order, "promo_code", None),
        "tax": order.tax,
        "shipping": order.shipping,
        "status": order.status,
        "shipping_address": order.shipping_address,
        "notes": getattr(order, "notes", None) or "",
        "created_at": order.created_at.isoformat(),
        "updated_at": order.updated_at.isoformat(),
    }


@router.get("/stats", response_model=AdminStats)
async def get_admin_stats(
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Get admin dashboard statistics (excludes cancelled orders from revenue)."""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        total_products = db.query(ProductModel).count()
        total_orders = db.query(OrderModel).count()
        non_cancelled_totals = (
            db.query(OrderModel.total)
            .filter(OrderModel.status != "cancelled")
            .all()
        )
        total_revenue = round(sum(row.total for row in non_cancelled_totals if row.total), 2)
        pending_orders = db.query(OrderModel).filter(OrderModel.status == "pending").count()
        low_stock_products = db.query(ProductModel).filter(ProductModel.stock < 10).count()

        return AdminStats(
            total_products=total_products,
            total_orders=total_orders,
            total_revenue=total_revenue,
            pending_orders=pending_orders,
            low_stock_products=low_stock_products,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Product Management
@router.post("/products", response_model=dict)
async def create_product(
    product: ProductCreate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Create a new product"""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    if product.price <= 0:
        raise HTTPException(status_code=400, detail="Price must be greater than 0")
    if product.stock < 0:
        raise HTTPException(status_code=400, detail="Stock cannot be negative")
    if not product.name.strip():
        raise HTTPException(status_code=400, detail="Product name is required")

    try:
        product_id = f"prod_{uuid.uuid4().hex[:12]}"
        now = datetime.utcnow()

        db_product = ProductModel(
            id=product_id,
            name=product.name.strip(),
            description=product.description.strip(),
            price=round(float(product.price), 2),
            mrp=round(float(product.mrp), 2) if product.mrp else None,
            brand=product.brand.strip() if product.brand else None,
            category=product.category.strip(),
            image_url=product.image_url.strip(),
            images=product.images,
            variants=product.variants,
            specifications=product.specifications,
            tags=product.tags,
            warranty=product.warranty,
            return_policy=product.return_policy,
            stock=product.stock,
            rating=0.0,
            created_at=now,
            updated_at=now,
        )

        db.add(db_product)
        _record_audit_log(
            db, current_user_id, "create_product", "product", product_id, {"name": db_product.name}
        )
        db.commit()
        db.refresh(db_product)

        return {"message": "Product created successfully", "product_id": product_id}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/products", response_model=List[dict])
async def get_admin_products(
    request: Request,
    current_user_id: str = Depends(verify_token),
    page: int = 1,
    limit: int = 1000,
    db: Session = Depends(get_db),
):
    """Get all products for admin management"""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        if limit >= 1000:
            db_products = db.query(ProductModel).order_by(ProductModel.created_at.desc()).all()
        else:
            offset = (max(page, 1) - 1) * limit
            db_products = (
                db.query(ProductModel)
                .order_by(ProductModel.created_at.desc())
                .offset(offset)
                .limit(limit)
                .all()
            )

        products = []
        for db_product in db_products:
            products.append(
                {
                    "id": db_product.id,
                    "name": db_product.name,
                    "description": db_product.description,
                    "price": db_product.price,
                    "category": db_product.category,
                    "image_url": _normalize_image_url(db_product.image_url, request),
                    "stock": db_product.stock,
                    "rating": db_product.rating,
                    "created_at": db_product.created_at.isoformat(),
                    "updated_at": db_product.updated_at.isoformat(),
                }
            )
        return products
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/products/{product_id}")
async def update_product(
    product_id: str,
    product_update: ProductUpdate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Update product information"""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        db_product = db.query(ProductModel).filter(ProductModel.id == product_id).first()
        if not db_product:
            raise HTTPException(status_code=404, detail="Product not found")

        update_data = product_update.dict(exclude_unset=True)
        if "price" in update_data and update_data["price"] is not None:
            if update_data["price"] <= 0:
                raise HTTPException(status_code=400, detail="Price must be greater than 0")
            update_data["price"] = round(float(update_data["price"]), 2)
        if "stock" in update_data and update_data["stock"] is not None and update_data["stock"] < 0:
            raise HTTPException(status_code=400, detail="Stock cannot be negative")

        for field, value in update_data.items():
            setattr(db_product, field, value)

        db_product.updated_at = datetime.utcnow()
        _record_audit_log(
            db, current_user_id, "update_product", "product", product_id, update_data
        )
        db.commit()
        db.refresh(db_product)

        return {"message": "Product updated successfully"}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/products/{product_id}")
async def delete_product(
    product_id: str,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Delete a product and clean up cart/favorite references"""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        db_product = db.query(ProductModel).filter(ProductModel.id == product_id).first()
        if not db_product:
            raise HTTPException(status_code=404, detail="Product not found")

        db.query(CartItemModel).filter(CartItemModel.product_id == product_id).delete()
        db.query(FavoriteModel).filter(FavoriteModel.product_id == product_id).delete()
        _record_audit_log(
            db, current_user_id, "delete_product", "product", product_id, {"name": db_product.name}
        )
        db.delete(db_product)
        db.commit()

        return {"message": "Product deleted successfully"}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# Order Management
@router.get("/orders", response_model=List[dict])
async def get_admin_orders(
    request: Request,
    current_user_id: str = Depends(verify_token),
    page: int = 1,
    limit: int = 20,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Get all orders for admin management (newest first)"""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        query = db.query(OrderModel).order_by(OrderModel.created_at.desc())
        if status:
            query = query.filter(OrderModel.status == status)

        orders = query.offset((max(page, 1) - 1) * limit).limit(limit).all()
        return [_format_admin_order(order, db, request) for order in orders]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def _apply_order_update(order: OrderModel, status: Optional[str], notes: Optional[str], db: Session):
    if status is not None:
        normalized_status = status.strip().lower()
        if normalized_status not in VALID_ORDER_STATUSES:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid order status. Allowed: {', '.join(sorted(VALID_ORDER_STATUSES))}",
            )
        # Restore stock when cancelling or returning an active order
        if normalized_status in ("cancelled", "returned") and order.status not in ("cancelled", "returned"):
            order_items = db.query(OrderItemModel).filter(OrderItemModel.order_id == order.id).all()
            for item in order_items:
                product = db.query(ProductModel).filter(ProductModel.id == item.product_id).first()
                if product:
                    product.stock = (product.stock or 0) + item.quantity
                    product.updated_at = datetime.utcnow()
        order.status = normalized_status

    if notes is not None:
        order.notes = notes

    order.updated_at = datetime.utcnow()


@router.put("/orders/{order_id}")
async def update_order(
    order_id: str,
    order_update: OrderUpdate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Update order status and/or admin notes without overwriting shipping_address"""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")

        update_data = order_update.dict(exclude_unset=True)
        _apply_order_update(
            order,
            update_data.get("status"),
            update_data.get("notes"),
            db,
        )
        _record_audit_log(
            db, current_user_id, "update_order", "order", order_id, update_data
        )

        db.commit()
        db.refresh(order)
        return {"message": "Order updated successfully"}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update order: {str(e)}")


@router.put("/orders/{order_id}/status")
async def update_order_status(
    order_id: str,
    status_update: OrderStatusUpdate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Alias endpoint to update order status"""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")

        _apply_order_update(order, status_update.status, None, db)
        _record_audit_log(
            db, current_user_id, "update_order_status", "order", order_id, {"status": status_update.status}
        )
        db.commit()
        db.refresh(order)
        return {"message": "Order status updated successfully"}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update order status: {str(e)}")


@router.get("/orders/{order_id}")
async def get_admin_order(
    order_id: str,
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Get specific order details for admin"""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")
        return _format_admin_order(order, db, request)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    """Hash a password using bcrypt"""
    return pwd_context.hash(password)


@router.post("/init-database")
async def initialize_database(db: Session = Depends(get_db)):
    """Initialize database with admin user and sample products if no admin exists yet."""
    try:
        existing_admin = db.query(UserModel).filter(UserModel.role == "admin").first()
        if existing_admin:
            return {"message": "Database already initialized", "admin_exists": True}

        admin_user = UserModel(
            id=str(uuid.uuid4()),
            email="admin@ecommerce.com",
            name="Admin User",
            password_hash=hash_password("admin123"),
            role="admin",
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        )
        db.add(admin_user)

        if db.query(ProductModel).count() == 0:
            from app.routers.products import mock_products
            for p in mock_products:
                db.add(
                    ProductModel(
                        id=p["id"],
                        name=p["name"],
                        description=p["description"],
                        price=p["price"],
                        category=p["category"],
                        image_url=p["image_url"],
                        stock=p["stock"],
                        rating=p["rating"],
                        created_at=datetime.utcnow(),
                        updated_at=datetime.utcnow(),
                    )
                )

        db.commit()
        return {"message": "Database initialized successfully", "admin_created": True}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to initialize database: {str(e)}")


@router.get("/analytics")
async def get_admin_analytics(
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Structured analytics endpoint designed for Admin dashboard & Admin AI Agent."""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    since = datetime.utcnow() - timedelta(days=30)
    orders = db.query(OrderModel).filter(OrderModel.created_at >= since).all()

    status_breakdown: Dict[str, int] = {}
    revenue_by_day: Dict[str, float] = {}
    for o in orders:
        status_breakdown[o.status] = status_breakdown.get(o.status, 0) + 1
        if o.status not in ("cancelled", "returned"):
            day_key = o.created_at.strftime("%Y-%m-%d")
            revenue_by_day[day_key] = round(revenue_by_day.get(day_key, 0.0) + (o.total or 0.0), 2)

    top_items = (
        db.query(
            OrderItemModel.product_id,
            OrderItemModel.name,
            func.sum(OrderItemModel.quantity).label("units_sold"),
            func.sum(OrderItemModel.subtotal).label("revenue"),
        )
        .group_by(OrderItemModel.product_id, OrderItemModel.name)
        .order_by(func.sum(OrderItemModel.quantity).desc())
        .limit(5)
        .all()
    )

    low_stock = (
        db.query(ProductModel)
        .filter(ProductModel.stock < 10)
        .order_by(ProductModel.stock.asc())
        .all()
    )

    total_customers = db.query(UserModel).filter(UserModel.role == "customer").count()

    return {
        "currency": "INR",
        "period_days": 30,
        "total_customers": total_customers,
        "orders_by_status": status_breakdown,
        "revenue_by_day": [
            {"date": d, "revenue": v} for d, v in sorted(revenue_by_day.items())
        ],
        "top_products": [
            {
                "product_id": pid,
                "name": name,
                "units_sold": int(units or 0),
                "revenue": round(float(rev or 0.0), 2),
            }
            for pid, name, units, rev in top_items
        ],
        "low_stock_items": [
            {"id": p.id, "name": p.name, "stock": p.stock, "category": p.category}
            for p in low_stock
        ],
    }


@router.get("/audit-logs")
async def get_audit_logs(
    current_user_id: str = Depends(verify_token),
    limit: int = 50,
    db: Session = Depends(get_db),
):
    """List recent admin/agent audit log entries."""
    if not check_admin_role(current_user_id, db):
        raise HTTPException(status_code=403, detail="Admin access required")

    logs = (
        db.query(AdminAuditLogModel)
        .order_by(AdminAuditLogModel.created_at.desc())
        .limit(min(limit, 200))
        .all()
    )
    return [
        {
            "id": l.id,
            "admin_id": l.admin_id,
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": l.details,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]

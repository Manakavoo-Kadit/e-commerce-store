from fastapi import APIRouter, HTTPException, Query, Depends, Request
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Tuple, Any
from sqlalchemy import func
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from app.database import get_db
from app.models import (
    Product as ProductModel,
    ProductReview as ProductReviewModel,
    ProductQuestion as ProductQuestionModel,
    User as UserModel,
)
from app.routers.auth import verify_token

router = APIRouter()


# Pydantic models
class Product(BaseModel):
    id: str
    name: str
    description: str
    price: float
    mrp: Optional[float] = None
    discount_percent: Optional[int] = None
    brand: Optional[str] = None
    currency: str = "INR"
    category: str
    image_url: str
    images: List[str] = []
    variants: List[Dict[str, Any]] = []
    specifications: Dict[str, Any] = {}
    tags: List[str] = []
    warranty: Optional[str] = None
    return_policy: Optional[str] = None
    stock: int
    rating: Optional[float] = None
    review_count: int = 0


class ProductList(BaseModel):
    products: List[Product]
    total: int
    page: int
    limit: int
    has_next: bool
    has_prev: bool


class Category(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    image_url: Optional[str] = None


class ReviewCreate(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    title: Optional[str] = Field(default="", max_length=120)
    comment: str = Field(..., min_length=3, max_length=1500)


class ReviewResponse(BaseModel):
    id: int
    product_id: str
    user_id: str
    user_name: str
    rating: int
    title: Optional[str] = None
    comment: str
    created_at: datetime


class ReviewListResponse(BaseModel):
    reviews: List[ReviewResponse]
    total: int
    average_rating: float


class QuestionCreate(BaseModel):
    question: str = Field(..., min_length=5, max_length=500)


class AnswerCreate(BaseModel):
    answer: str = Field(..., min_length=2, max_length=1000)


class QuestionResponse(BaseModel):
    id: int
    product_id: str
    user_name: str
    question: str
    answer: Optional[str] = None
    answered_by: Optional[str] = None
    created_at: datetime
    answered_at: Optional[datetime] = None


# Rich sample products with unique photography, MRP, brand, variants, specs, and zero fake reviews
mock_products = [
    {
        "id": "1",
        "name": "Wireless Bluetooth Headphones",
        "description": "Studio-grade active noise-cancelling over-ear headphones with 40-hour battery life, multipoint Bluetooth 5.3, and plush memory foam ear cushions.",
        "price": 2499.00,
        "mrp": 3499.00,
        "brand": "SoundCraft",
        "currency": "INR",
        "category": "Electronics",
        "image_url": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600",
        "images": [
            "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600",
            "https://images.unsplash.com/photo-1484704849700-f032a568e944?w=600",
            "https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=600",
        ],
        "variants": [
            {"name": "Color", "options": ["Matte Black", "Midnight Blue", "Silver"]},
        ],
        "specifications": {
            "Driver Size": "40mm Dynamic",
            "Battery Life": "Up to 40 Hours",
            "Connectivity": "Bluetooth 5.3 + USB-C",
            "Noise Cancellation": "Active Hybrid ANC",
            "Weight": "245g",
        },
        "tags": ["bestseller", "audio", "wireless", "anc"],
        "warranty": "1 Year Manufacturer Warranty",
        "return_policy": "30-day easy replacement & return",
        "stock": 50,
        "rating": 0.0,
        "review_count": 0,
    },
    {
        "id": "2",
        "name": "Smart Fitness Watch",
        "description": "AMOLED fitness smartwatch with continuous heart-rate monitoring, SpO2 tracking, built-in GPS, and 7-day battery endurance.",
        "price": 4999.00,
        "mrp": 6499.00,
        "brand": "PulseTech",
        "currency": "INR",
        "category": "Electronics",
        "image_url": "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600",
        "images": [
            "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600",
            "https://images.unsplash.com/photo-1579586337278-3befd40fd17a?w=600",
        ],
        "variants": [
            {"name": "Strap", "options": ["Obsidian Black", "Slate Grey", "Coral"]},
            {"name": "Case Size", "options": ["42mm", "46mm"]},
        ],
        "specifications": {
            "Display": "1.43-inch AMOLED",
            "Water Resistance": "5 ATM (50m)",
            "Sensors": "Heart Rate, SpO2, Accelerometer, GPS",
            "Battery": "7 Days Typical Use",
        },
        "tags": ["bestseller", "wearable", "fitness"],
        "warranty": "1 Year Manufacturer Warranty",
        "return_policy": "30-day easy replacement & return",
        "stock": 25,
        "rating": 0.0,
        "review_count": 0,
    },
    {
        "id": "3",
        "name": "Organic Cotton T-Shirt",
        "description": "Breathable 100% GOTS-certified organic combed cotton crew-neck tee with pre-shrunk tailored fit for everyday comfort.",
        "price": 799.00,
        "mrp": 999.00,
        "brand": "PureWeave",
        "currency": "INR",
        "category": "Clothing",
        "image_url": "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600",
        "images": [
            "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600",
            "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=600",
        ],
        "variants": [
            {"name": "Size", "options": ["S", "M", "L", "XL"]},
            {"name": "Color", "options": ["Classic White", "Charcoal", "Olive"]},
        ],
        "specifications": {
            "Fabric": "100% Organic Cotton (180 GSM)",
            "Fit": "Regular Tailored Fit",
            "Care": "Machine Wash Cold",
        },
        "tags": ["eco-friendly", "essentials", "cotton"],
        "warranty": "Quality Stitch Guarantee",
        "return_policy": "30-day size exchange & return",
        "stock": 100,
        "rating": 0.0,
        "review_count": 0,
    },
    {
        "id": "4",
        "name": "Stainless Steel Water Bottle",
        "description": "Double-wall vacuum insulated 750ml bottle made with food-grade 18/8 stainless steel — keeps drinks icy cold for 24h or hot for 12h.",
        "price": 599.00,
        "mrp": 799.00,
        "brand": "HydroPeak",
        "currency": "INR",
        "category": "Home & Garden",
        "image_url": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
        "images": [
            "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
            "https://images.unsplash.com/photo-1523362628745-0c100150b504?w=600",
        ],
        "variants": [
            {"name": "Color", "options": ["Sage Green", "Matte Black", "Brushed Steel"]},
        ],
        "specifications": {
            "Capacity": "750 ml",
            "Material": "18/8 BPA-Free Stainless Steel",
            "Insulation": "24h Cold / 12h Hot",
        },
        "tags": ["hydration", "kitchen", "travel"],
        "warranty": "1 Year Leak-Proof Warranty",
        "return_policy": "30-day easy return",
        "stock": 75,
        "rating": 0.0,
        "review_count": 0,
    },
    {
        "id": "5",
        "name": "Professional Camera Lens",
        "description": "Fast 50mm f/1.8 prime lens with multi-coated optical glass for razor-sharp portraits, creamy bokeh, and low-light clarity.",
        "price": 14999.00,
        "mrp": 18999.00,
        "brand": "OptiPro",
        "currency": "INR",
        "category": "Electronics",
        "image_url": "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=600",
        "images": [
            "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=600",
            "https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=600",
        ],
        "variants": [
            {"name": "Mount", "options": ["Sony E-Mount", "Canon RF", "Nikon Z"]},
        ],
        "specifications": {
            "Focal Length": "50mm",
            "Aperture": "f/1.8 – f/22",
            "Filter Thread": "58mm",
            "Autofocus": "Silent Stepping Motor",
        },
        "tags": ["photography", "pro", "lens"],
        "warranty": "2 Year Official Warranty",
        "return_policy": "14-day unopened/defective replacement",
        "stock": 15,
        "rating": 0.0,
        "review_count": 0,
    },
    {
        "id": "6",
        "name": "Leather Handbag",
        "description": "Structured vegan-leather tote handbag with padded laptop sleeve, internal zip organizers, and detachable crossbody strap.",
        "price": 2199.00,
        "mrp": 2999.00,
        "brand": "UrbanCraft",
        "currency": "INR",
        "category": "Clothing",
        "image_url": "https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=600",
        "images": [
            "https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=600",
            "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=600",
        ],
        "variants": [
            {"name": "Color", "options": ["Tan", "Espresso Brown", "Black"]},
        ],
        "specifications": {
            "Material": "Textured Vegan Leather",
            "Dimensions": "34 x 26 x 12 cm",
            "Compartments": "3 Main + Zip Pocket",
        },
        "tags": ["fashion", "handbag", "work"],
        "warranty": "6 Months Hardware Warranty",
        "return_policy": "30-day easy return",
        "stock": 30,
        "rating": 0.0,
        "review_count": 0,
    },
    {
        "id": "7",
        "name": "Canvas Backpack",
        "description": "Weather-resistant heavy-duty canvas travel backpack with 15.6-inch padded laptop compartment and ergonomic airflow back panel.",
        "price": 1299.00,
        "mrp": 1699.00,
        "brand": "TrailGear",
        "currency": "INR",
        "category": "Clothing",
        "image_url": "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600",
        "images": [
            "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600",
            "https://images.unsplash.com/photo-1622560480605-d83c853bc5c3?w=600",
        ],
        "variants": [
            {"name": "Color", "options": ["Olive Khaki", "Charcoal", "Navy"]},
        ],
        "specifications": {
            "Capacity": "24 Liters",
            "Laptop Fit": "Up to 15.6 inches",
            "Material": "Water-Repellent Waxed Canvas",
        },
        "tags": ["travel", "backpack", "laptop"],
        "warranty": "1 Year Stitch & Zipper Warranty",
        "return_policy": "30-day easy return",
        "stock": 40,
        "rating": 0.0,
        "review_count": 0,
    },
    {
        "id": "8",
        "name": "Cotton Tote Bag",
        "description": "Heavyweight 12oz unbleached organic cotton everyday tote bag with reinforced shoulder straps and inner key pocket.",
        "price": 399.00,
        "mrp": 499.00,
        "brand": "PureWeave",
        "currency": "INR",
        "category": "Clothing",
        "image_url": "https://images.unsplash.com/photo-1597484661643-2f5fef640dd1?w=600",
        "images": [
            "https://images.unsplash.com/photo-1597484661643-2f5fef640dd1?w=600",
        ],
        "variants": [
            {"name": "Color", "options": ["Natural Cream", "Sage"]},
        ],
        "specifications": {
            "Fabric": "12oz Organic Canvas",
            "Load Capacity": "12 kg",
        },
        "tags": ["eco-friendly", "tote", "everyday"],
        "warranty": "Quality Stitch Guarantee",
        "return_policy": "30-day easy return",
        "stock": 60,
        "rating": 0.0,
        "review_count": 0,
    },
]

mock_categories = [
    {
        "id": "1",
        "name": "Electronics",
        "description": "Audio, smartwatches, and photography gear",
        "image_url": "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=500",
    },
    {
        "id": "2",
        "name": "Clothing",
        "description": "Organic apparel, backpacks, and everyday carry",
        "image_url": "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=500",
    },
    {
        "id": "3",
        "name": "Home & Garden",
        "description": "Insulated bottles and lifestyle essentials",
        "image_url": "https://images.unsplash.com/photo-1556228453-efd6c1ff04f6?w=500",
    },
    {
        "id": "4",
        "name": "Sports",
        "description": "Activewear and fitness gear",
        "image_url": "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=500",
    },
]


def _normalize_image_url(raw_url: Optional[str], request: Request) -> Optional[str]:
    """Normalize image URLs to avoid mixed content and host mismatches."""
    if not raw_url:
        return raw_url

    url = raw_url.strip()
    base = str(request.base_url).rstrip("/")

    if url.startswith("https://storage.googleapis.com") or url.startswith("https://storage.cloud.google.com"):
        return url

    if "/uploads/" in url:
        uploads_index = url.find("/uploads/")
        url = url[uploads_index:]

    if url.startswith("/uploads"):
        import os
        GCS_BUCKET_NAME = os.getenv("GCS_BUCKET_NAME", "")
        if GCS_BUCKET_NAME:
            filename = url.replace("/uploads/", "").lstrip("/")
            if filename:
                return f"https://storage.googleapis.com/{GCS_BUCKET_NAME}/uploads/{filename}"
        return f"{base}{url}"

    localhost_prefixes = (
        "http://localhost",
        "http://127.0.0.1",
        "http://0.0.0.0",
        "https://localhost",
        "https://127.0.0.1",
        "https://0.0.0.0",
    )
    if url.startswith(localhost_prefixes):
        try:
            from urllib.parse import urlparse
            parsed = urlparse(url)
            path_and_query = parsed.path or ""
            if parsed.query:
                path_and_query += f"?{parsed.query}"
            return f"{base}{path_and_query}"
        except Exception:
            return base

    if url.startswith("http://"):
        return "https://" + url[len("http://"):]

    return url


def _get_review_stats_map(db: Session, product_ids: List[str]) -> Dict[str, Tuple[int, float]]:
    """Return {product_id: (review_count, avg_rating)} in a single query."""
    if not product_ids:
        return {}
    rows = (
        db.query(
            ProductReviewModel.product_id,
            func.count(ProductReviewModel.id),
            func.avg(ProductReviewModel.rating),
        )
        .filter(ProductReviewModel.product_id.in_(product_ids))
        .group_by(ProductReviewModel.product_id)
        .all()
    )
    return {
        pid: (int(cnt), round(float(avg), 1) if avg is not None else 0.0)
        for pid, cnt, avg in rows
    }


def _to_product_schema(
    db_product: ProductModel,
    request: Request,
    review_stats: Optional[Dict[str, Tuple[int, float]]] = None,
) -> Product:
    stats = (review_stats or {}).get(db_product.id)
    review_count = stats[0] if stats else 0
    # Never fabricate a rating when there are 0 real reviews
    rating = stats[1] if (stats and stats[0] > 0) else None

    primary_img = _normalize_image_url(db_product.image_url, request) or ""
    raw_gallery = getattr(db_product, "images", None) or []
    gallery = [_normalize_image_url(img, request) for img in raw_gallery if img]
    if primary_img and primary_img not in gallery:
        gallery = [primary_img] + gallery

    mrp_val = getattr(db_product, "mrp", None)
    discount_percent = None
    if mrp_val and mrp_val > db_product.price:
        discount_percent = int(round(((mrp_val - db_product.price) / mrp_val) * 100))

    return Product(
        id=db_product.id,
        name=db_product.name,
        description=db_product.description or "",
        price=db_product.price,
        mrp=mrp_val,
        discount_percent=discount_percent,
        brand=getattr(db_product, "brand", None),
        currency="INR",
        category=db_product.category or "",
        image_url=primary_img,
        images=gallery,
        variants=getattr(db_product, "variants", None) or [],
        specifications=getattr(db_product, "specifications", None) or {},
        tags=getattr(db_product, "tags", None) or [],
        warranty=getattr(db_product, "warranty", None),
        return_policy=getattr(db_product, "return_policy", None),
        stock=db_product.stock or 0,
        rating=rating,
        review_count=review_count,
    )


@router.get("/store-info")
async def get_store_info():
    """Structured store policies & FAQ for both UI and Customer AI Agent."""
    return {
        "currency": "INR",
        "currency_symbol": "₹",
        "free_shipping_threshold": 499,
        "standard_shipping_fee": 49,
        "tax_rate_percent": 8,
        "promo_codes": [
            {"code": "SAVE10", "description": "10% off your order"},
            {"code": "WELCOME15", "description": "15% off your first order"},
            {"code": "FREESHIP", "description": "Free shipping on any order"},
        ],
        "return_policy": {
            "window_days": 30,
            "summary": "30-day easy returns & replacements for unused items in original packaging.",
        },
        "support_hours": "24/7 Customer Support",
    }


@router.get("/delivery-estimate")
async def get_delivery_estimate(pincode: str = Query(..., min_length=6, max_length=6)):
    """Check delivery availability and ETA for an Indian 6-digit PIN code."""
    clean_pin = pincode.strip()
    if not clean_pin.isdigit() or len(clean_pin) != 6 or clean_pin.startswith("0"):
        raise HTTPException(status_code=400, detail="Please enter a valid 6-digit Indian PIN code")

    first_digit = int(clean_pin[0])
    days = 2 if first_digit in (1, 4, 5, 6) else 4
    eta_date = (datetime.utcnow() + timedelta(days=days)).strftime("%a, %d %b")
    return {
        "pincode": clean_pin,
        "serviceable": True,
        "estimated_days": days,
        "estimated_date": eta_date,
        "cod_available": True,
        "message": f"Estimated delivery by {eta_date} ({days} business days). Cash on Delivery available.",
    }


@router.get("/filters/meta")
async def get_filter_metadata(db: Session = Depends(get_db)):
    """Return available filter values so UI hides empty filter controls."""
    categories = [
        c[0] for c in db.query(ProductModel.category).distinct().all() if c[0]
    ]
    brands = sorted(
        {b[0] for b in db.query(ProductModel.brand).distinct().all() if b[0]}
    )
    has_reviews = db.query(ProductReviewModel).count() > 0
    has_discounts = (
        db.query(ProductModel)
        .filter(ProductModel.mrp.isnot(None), ProductModel.mrp > ProductModel.price)
        .count()
        > 0
    )
    min_price = db.query(func.min(ProductModel.price)).scalar() or 0
    max_price = db.query(func.max(ProductModel.price)).scalar() or 0

    return {
        "categories": sorted(categories),
        "brands": brands,
        "has_ratings": has_reviews,
        "has_discounts": has_discounts,
        "min_price": min_price,
        "max_price": max_price,
    }


@router.get("/", response_model=ProductList)
async def get_products(
    request: Request,
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(10, ge=1, le=100, description="Items per page"),
    category: Optional[str] = Query(None, description="Filter by category"),
    brand: Optional[str] = Query(None, description="Filter by brand"),
    search: Optional[str] = Query(None, description="Search query"),
    min_price: Optional[float] = Query(None, ge=0, description="Minimum price"),
    max_price: Optional[float] = Query(None, ge=0, description="Maximum price"),
    min_rating: Optional[float] = Query(None, ge=1, le=5, description="Minimum rating"),
    in_stock: Optional[bool] = Query(None, description="Filter only in-stock products"),
    on_sale: Optional[bool] = Query(None, description="Filter only discounted products"),
    sort_by: Optional[str] = Query("name", description="Sort by field"),
    sort_order: Optional[str] = Query("asc", description="Sort order (asc/desc)"),
    db: Session = Depends(get_db),
):
    """Get products with filtering, searching, and pagination"""
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(status_code=400, detail="min_price cannot be greater than max_price")

    try:
        query = db.query(ProductModel)

        if category:
            query = query.filter(ProductModel.category.ilike(f"%{category.strip()}%"))

        if brand:
            query = query.filter(ProductModel.brand.ilike(f"%{brand.strip()}%"))

        if search:
            search_term = f"%{search.strip()}%"
            query = query.filter(
                ProductModel.name.ilike(search_term)
                | ProductModel.description.ilike(search_term)
                | ProductModel.category.ilike(search_term)
                | ProductModel.brand.ilike(search_term)
            )

        if min_price is not None:
            query = query.filter(ProductModel.price >= min_price)
        if max_price is not None:
            query = query.filter(ProductModel.price <= max_price)
        if min_rating is not None:
            query = query.filter(ProductModel.rating >= min_rating)
        if in_stock:
            query = query.filter(ProductModel.stock > 0)
        if on_sale:
            query = query.filter(ProductModel.mrp.isnot(None), ProductModel.mrp > ProductModel.price)

        order_dir = (sort_order or "asc").lower()
        sort_key = (sort_by or "name").lower()
        sort_columns = {
            "name": ProductModel.name,
            "price": ProductModel.price,
            "rating": ProductModel.rating,
            "created_at": ProductModel.created_at,
            "newest": ProductModel.created_at,
        }
        col = sort_columns.get(sort_key, ProductModel.name)
        query = query.order_by(col.desc() if order_dir == "desc" else col.asc())

        total = query.count()
        offset = (page - 1) * limit
        db_products = query.offset(offset).limit(limit).all()

        stats_map = _get_review_stats_map(db, [p.id for p in db_products])
        products = [_to_product_schema(p, request, stats_map) for p in db_products]

        return ProductList(
            products=products,
            total=total,
            page=page,
            limit=limit,
            has_next=offset + limit < total,
            has_prev=page > 1,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/categories", response_model=List[Category])
async def get_categories(db: Session = Depends(get_db)):
    """Get all product categories from database with category imagery"""
    cat_images = {c["name"]: c.get("image_url") for c in mock_categories}
    cat_descs = {c["name"]: c.get("description") for c in mock_categories}
    try:
        categories = db.query(ProductModel.category).distinct().all()
        category_list = []
        for idx, (category_name,) in enumerate(categories, start=1):
            if category_name:
                category_list.append(
                    Category(
                        id=str(idx),
                        name=category_name,
                        description=cat_descs.get(category_name, f"Products in {category_name} category"),
                        image_url=cat_images.get(category_name),
                    )
                )

        if not category_list:
            category_list = [Category(**c) for c in mock_categories]

        return category_list
    except Exception as e:
        print(f"Error in categories: {e}", flush=True)
        return [Category(**c) for c in mock_categories]


@router.get("/featured", response_model=List[Product])
async def get_featured_products(
    request: Request,
    limit: int = Query(4, ge=1, le=12),
    db: Session = Depends(get_db),
):
    """Get featured products"""
    try:
        db_products = (
            db.query(ProductModel)
            .filter(ProductModel.stock > 0)
            .order_by(ProductModel.rating.desc(), ProductModel.created_at.desc())
            .limit(limit)
            .all()
        )
        stats_map = _get_review_stats_map(db, [p.id for p in db_products])
        return [_to_product_schema(p, request, stats_map) for p in db_products]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error: {str(e)}")


@router.get("/deals", response_model=List[Product])
async def get_deal_products(
    request: Request,
    limit: int = Query(4, ge=1, le=12),
    db: Session = Depends(get_db),
):
    """Get discounted products (Deals of the Day)"""
    try:
        db_products = (
            db.query(ProductModel)
            .filter(
                ProductModel.stock > 0,
                ProductModel.mrp.isnot(None),
                ProductModel.mrp > ProductModel.price,
            )
            .order_by((ProductModel.mrp - ProductModel.price).desc())
            .limit(limit)
            .all()
        )
        stats_map = _get_review_stats_map(db, [p.id for p in db_products])
        return [_to_product_schema(p, request, stats_map) for p in db_products]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error: {str(e)}")


@router.get("/search/suggestions")
async def get_search_suggestions(
    q: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    """Get live search suggestions from database products and categories"""
    try:
        term = q.strip()
        if len(term) < 2:
            return {"suggestions": []}

        like_term = f"%{term}%"
        suggestions: List[str] = []
        seen = set()

        matched_products = (
            db.query(ProductModel.name)
            .filter(ProductModel.name.ilike(like_term))
            .limit(6)
            .all()
        )
        for (name,) in matched_products:
            if name and name.lower() not in seen:
                seen.add(name.lower())
                suggestions.append(name)

        matched_categories = (
            db.query(ProductModel.category)
            .filter(ProductModel.category.ilike(like_term))
            .distinct()
            .limit(4)
            .all()
        )
        for (cat,) in matched_categories:
            if cat and cat.lower() not in seen:
                seen.add(cat.lower())
                suggestions.append(cat)

        return {"suggestions": suggestions[:6]}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{product_id}/related", response_model=List[Product])
async def get_related_products(
    product_id: str,
    request: Request,
    limit: int = Query(4, ge=1, le=8),
    db: Session = Depends(get_db),
):
    """Get related products in the same category."""
    db_product = db.query(ProductModel).filter(ProductModel.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")

    related = (
        db.query(ProductModel)
        .filter(
            ProductModel.id != product_id,
            ProductModel.category == db_product.category,
        )
        .order_by(ProductModel.rating.desc())
        .limit(limit)
        .all()
    )
    stats_map = _get_review_stats_map(db, [p.id for p in related])
    return [_to_product_schema(p, request, stats_map) for p in related]


@router.get("/{product_id}/reviews", response_model=ReviewListResponse)
async def get_product_reviews(product_id: str, db: Session = Depends(get_db)):
    """Get real customer reviews for a product."""
    db_product = db.query(ProductModel).filter(ProductModel.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")

    reviews = (
        db.query(ProductReviewModel)
        .filter(ProductReviewModel.product_id == product_id)
        .order_by(ProductReviewModel.created_at.desc())
        .all()
    )
    avg_rating = round(sum(r.rating for r in reviews) / len(reviews), 1) if reviews else 0.0
    return ReviewListResponse(
        reviews=[
            ReviewResponse(
                id=r.id,
                product_id=r.product_id,
                user_id=r.user_id,
                user_name=r.user_name,
                rating=r.rating,
                title=r.title,
                comment=r.comment,
                created_at=r.created_at,
            )
            for r in reviews
        ],
        total=len(reviews),
        average_rating=avg_rating,
    )


@router.post("/{product_id}/reviews", response_model=ReviewResponse)
async def upsert_product_review(
    product_id: str,
    review_data: ReviewCreate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Create or update a customer's review for a product and recalculate average rating."""
    db_product = db.query(ProductModel).filter(ProductModel.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")

    user = db.query(UserModel).filter(UserModel.id == current_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    comment = review_data.comment.strip()
    if len(comment) < 3:
        raise HTTPException(status_code=400, detail="Review comment must be at least 3 characters")

    existing = (
        db.query(ProductReviewModel)
        .filter(
            ProductReviewModel.product_id == product_id,
            ProductReviewModel.user_id == current_user_id,
        )
        .first()
    )
    now = datetime.utcnow()
    if existing:
        existing.rating = review_data.rating
        existing.title = (review_data.title or "").strip() or None
        existing.comment = comment
        existing.user_name = user.name
        existing.updated_at = now
        db_review = existing
    else:
        db_review = ProductReviewModel(
            product_id=product_id,
            user_id=current_user_id,
            user_name=user.name,
            rating=review_data.rating,
            title=(review_data.title or "").strip() or None,
            comment=comment,
            created_at=now,
            updated_at=now,
        )
        db.add(db_review)

    db.flush()

    avg_val = (
        db.query(func.avg(ProductReviewModel.rating))
        .filter(ProductReviewModel.product_id == product_id)
        .scalar()
    )
    if avg_val is not None:
        db_product.rating = round(float(avg_val), 1)
        db_product.updated_at = now

    db.commit()
    db.refresh(db_review)

    return ReviewResponse(
        id=db_review.id,
        product_id=db_review.product_id,
        user_id=db_review.user_id,
        user_name=db_review.user_name,
        rating=db_review.rating,
        title=db_review.title,
        comment=db_review.comment,
        created_at=db_review.created_at,
    )


@router.get("/{product_id}/questions", response_model=List[QuestionResponse])
async def get_product_questions(product_id: str, db: Session = Depends(get_db)):
    """Get Q&A entries for a product."""
    db_product = db.query(ProductModel).filter(ProductModel.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")

    rows = (
        db.query(ProductQuestionModel)
        .filter(ProductQuestionModel.product_id == product_id)
        .order_by(ProductQuestionModel.created_at.desc())
        .all()
    )
    return [
        QuestionResponse(
            id=r.id,
            product_id=r.product_id,
            user_name=r.user_name,
            question=r.question,
            answer=r.answer,
            answered_by=r.answered_by,
            created_at=r.created_at,
            answered_at=r.answered_at,
        )
        for r in rows
    ]


@router.post("/{product_id}/questions", response_model=QuestionResponse)
async def ask_product_question(
    product_id: str,
    payload: QuestionCreate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Allow an authenticated user to post a question about a product."""
    db_product = db.query(ProductModel).filter(ProductModel.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")

    user = db.query(UserModel).filter(UserModel.id == current_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    row = ProductQuestionModel(
        product_id=product_id,
        user_id=current_user_id,
        user_name=user.name,
        question=payload.question.strip(),
        created_at=datetime.utcnow(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    return QuestionResponse(
        id=row.id,
        product_id=row.product_id,
        user_name=row.user_name,
        question=row.question,
        answer=row.answer,
        answered_by=row.answered_by,
        created_at=row.created_at,
        answered_at=row.answered_at,
    )


@router.put("/{product_id}/questions/{question_id}/answer", response_model=QuestionResponse)
async def answer_product_question(
    product_id: str,
    question_id: int,
    payload: AnswerCreate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Allow an admin to answer a product question."""
    user = db.query(UserModel).filter(UserModel.id == current_user_id).first()
    if not user or user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")

    row = (
        db.query(ProductQuestionModel)
        .filter(
            ProductQuestionModel.id == question_id,
            ProductQuestionModel.product_id == product_id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Question not found")

    row.answer = payload.answer.strip()
    row.answered_by = user.name
    row.answered_at = datetime.utcnow()
    db.commit()
    db.refresh(row)

    return QuestionResponse(
        id=row.id,
        product_id=row.product_id,
        user_name=row.user_name,
        question=row.question,
        answer=row.answer,
        answered_by=row.answered_by,
        created_at=row.created_at,
        answered_at=row.answered_at,
    )


@router.get("/{product_id}", response_model=Product)
async def get_product(product_id: str, request: Request, db: Session = Depends(get_db)):
    """Get product by ID"""
    try:
        db_product = db.query(ProductModel).filter(ProductModel.id == product_id).first()
        if not db_product:
            raise HTTPException(status_code=404, detail="Product not found")

        stats_map = _get_review_stats_map(db, [db_product.id])
        return _to_product_schema(db_product, request, stats_map)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

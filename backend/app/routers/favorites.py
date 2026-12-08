from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from typing import List
from sqlalchemy.orm import Session
from sqlalchemy import and_
from app.routers.auth import verify_token
from app.routers.products import _normalize_image_url, _get_review_stats_map
from app.database import get_db
from app.models import Favorite, Product

router = APIRouter()


# Pydantic models
class FavoriteResponse(BaseModel):
    product_id: str
    created_at: str


class FavoriteProductResponse(BaseModel):
    id: str
    name: str
    description: str
    price: float
    currency: str
    category: str
    image_url: str
    stock: int
    rating: float = None
    review_count: int = None


class FavoriteListResponse(BaseModel):
    favorites: List[FavoriteProductResponse]


@router.get("/", response_model=List[FavoriteProductResponse])
async def get_favorites(
    request: Request,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Get user's favorite products"""
    try:
        favorites = (
            db.query(Favorite)
            .filter(Favorite.user_id == current_user_id)
            .order_by(Favorite.created_at.desc())
            .all()
        )
        if not favorites:
            return []

        product_ids = [fav.product_id for fav in favorites]
        products = db.query(Product).filter(Product.id.in_(product_ids)).all()
        stats_map = _get_review_stats_map(db, [p.id for p in products])

        result = []
        for product in products:
            stats = stats_map.get(product.id)
            review_count = stats[0] if stats else 0
            rating = stats[1] if (stats and stats[0] > 0) else product.rating
            result.append(
                FavoriteProductResponse(
                    id=product.id,
                    name=product.name,
                    description=product.description or "",
                    price=product.price,
                    currency="INR",
                    category=product.category or "",
                    image_url=_normalize_image_url(product.image_url, request) or "",
                    stock=product.stock or 0,
                    rating=rating,
                    review_count=review_count,
                )
            )
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get favorites: {str(e)}")


@router.post("/{product_id}")
async def add_favorite(
    product_id: str,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Add a product to favorites"""
    try:
        product = db.query(Product).filter(Product.id == product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")

        existing = (
            db.query(Favorite)
            .filter(and_(Favorite.user_id == current_user_id, Favorite.product_id == product_id))
            .first()
        )
        if existing:
            return {"message": "Product already in favorites", "product_id": product_id}

        favorite = Favorite(user_id=current_user_id, product_id=product_id)
        db.add(favorite)
        db.commit()
        db.refresh(favorite)

        return {"message": "Product added to favorites", "product_id": product_id}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to add favorite: {str(e)}")


@router.delete("/{product_id}")
async def remove_favorite(
    product_id: str,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Remove a product from favorites"""
    try:
        favorite = (
            db.query(Favorite)
            .filter(and_(Favorite.user_id == current_user_id, Favorite.product_id == product_id))
            .first()
        )
        if not favorite:
            raise HTTPException(status_code=404, detail="Favorite not found")

        db.delete(favorite)
        db.commit()
        return {"message": "Product removed from favorites", "product_id": product_id}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to remove favorite: {str(e)}")


@router.get("/check/{product_id}")
async def check_favorite(
    product_id: str,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Check if a product is favorited by the user"""
    try:
        favorite = (
            db.query(Favorite)
            .filter(and_(Favorite.user_id == current_user_id, Favorite.product_id == product_id))
            .first()
        )
        return {"is_favorited": favorite is not None}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to check favorite: {str(e)}")

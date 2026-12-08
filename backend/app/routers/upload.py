from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
import os
import uuid
from app.routers.auth import verify_token
from app.database import get_db
from app.models import User as UserModel

router = APIRouter()

# Configuration
UPLOAD_DIR = "uploads"
GCS_BUCKET_NAME = os.getenv("GCS_BUCKET_NAME", "")
USE_GCS = bool(GCS_BUCKET_NAME)

if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR)

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5MB


def allowed_file(filename: str) -> bool:
    return any(filename.lower().endswith(ext) for ext in ALLOWED_EXTENSIONS)


def upload_to_gcs(file_content: bytes, filename: str) -> str:
    """Upload file to Google Cloud Storage and return public URL"""
    try:
        from google.cloud import storage

        client = storage.Client()
        bucket = client.bucket(GCS_BUCKET_NAME)
        blob = bucket.blob(f"uploads/{filename}")

        content_type = "image/jpeg"
        lower = filename.lower()
        if lower.endswith(".png"):
            content_type = "image/png"
        elif lower.endswith(".gif"):
            content_type = "image/gif"
        elif lower.endswith(".webp"):
            content_type = "image/webp"

        blob.upload_from_string(file_content, content_type=content_type)

        try:
            blob.make_public()
            return blob.public_url
        except Exception:
            from datetime import timedelta
            return blob.generate_signed_url(expiration=timedelta(days=365), method="GET")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to upload to cloud storage: {str(e)}")


@router.post("/image")
async def upload_image(
    file: UploadFile = File(...),
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Upload an image file to GCS (or local filesystem as fallback). Admin only."""
    user = db.query(UserModel).filter(UserModel.id == current_user_id).first()
    if not user or user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        if not file.filename:
            raise HTTPException(status_code=400, detail="No file provided")

        if not allowed_file(file.filename):
            raise HTTPException(
                status_code=400,
                detail=f"File type not allowed. Allowed types: {', '.join(ALLOWED_EXTENSIONS)}",
            )

        file_content = await file.read()
        if len(file_content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=400,
                detail=f"File too large. Maximum size: {MAX_FILE_SIZE // (1024 * 1024)}MB",
            )

        file_extension = os.path.splitext(file.filename)[1].lower()
        unique_filename = f"{uuid.uuid4()}{file_extension}"

        if USE_GCS:
            try:
                file_url = upload_to_gcs(file_content, unique_filename)
            except Exception:
                file_path = os.path.join(UPLOAD_DIR, unique_filename)
                with open(file_path, "wb") as buffer:
                    buffer.write(file_content)
                file_url = f"/uploads/{unique_filename}"
        else:
            file_path = os.path.join(UPLOAD_DIR, unique_filename)
            with open(file_path, "wb") as buffer:
                buffer.write(file_content)
            file_url = f"/uploads/{unique_filename}"

        return JSONResponse(
            content={
                "message": "Image uploaded successfully",
                "file_url": file_url,
                "filename": unique_filename,
                "original_filename": file.filename,
                "size": len(file_content),
            }
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")


@router.get("/image/{filename}")
async def get_image(filename: str):
    """Serve uploaded images from local filesystem fallback."""
    safe_filename = os.path.basename(filename)
    if not safe_filename or safe_filename != filename:
        raise HTTPException(status_code=400, detail="Invalid filename")

    upload_root = os.path.realpath(UPLOAD_DIR)
    file_path = os.path.realpath(os.path.join(upload_root, safe_filename))
    if not file_path.startswith(upload_root + os.sep) or not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Image not found")

    from fastapi.responses import FileResponse
    return FileResponse(file_path)

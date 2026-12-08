from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from typing import Optional, List
from app.config import JWT_CONFIG
from datetime import datetime, timedelta
import uuid
import secrets
import jwt
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, UserAddress, PasswordResetToken
from passlib.context import CryptContext

router = APIRouter()
security = HTTPBearer()

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def _truncate_password_bytes(password: str) -> str:
    """Safely truncate password to bcrypt's 72-byte limit."""
    encoded = password.encode("utf-8")
    if len(encoded) > 72:
        return encoded[:72].decode("utf-8", errors="ignore")
    return password


def hash_password(password: str) -> str:
    return pwd_context.hash(_truncate_password_bytes(password))


def verify_password(plain_password: str, password_hash: str) -> bool:
    return pwd_context.verify(_truncate_password_bytes(plain_password), password_hash)


def _split_name(full_name: Optional[str]):
    parts = (full_name or "").strip().split(" ", 1)
    first_name = parts[0] if parts and parts[0] else ""
    last_name = parts[1] if len(parts) > 1 else ""
    return first_name, last_name


# Pydantic models
class UserLogin(BaseModel):
    email: str
    password: str


class UserSignup(BaseModel):
    email: str
    password: str
    first_name: str
    last_name: str


class UserProfileUpdate(BaseModel):
    first_name: str
    last_name: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


class AddressCreate(BaseModel):
    label: str = "Home"
    first_name: str
    last_name: str
    phone: str
    address: str
    city: str
    state: str
    zip_code: str
    country: str = "India"
    is_default: bool = False


class AddressResponse(BaseModel):
    id: int
    label: str
    first_name: str
    last_name: str
    phone: str
    address: str
    city: str
    state: str
    zip_code: str
    country: str
    is_default: bool


class UserResponse(BaseModel):
    id: str
    email: str
    first_name: str
    last_name: str
    role: str
    access_token: str
    token_type: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str


def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=JWT_CONFIG["access_token_expire_minutes"])
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, JWT_CONFIG["secret_key"], algorithm=JWT_CONFIG["algorithm"])


def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_CONFIG["secret_key"],
            algorithms=[JWT_CONFIG["algorithm"]],
        )
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user_id
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


@router.post("/signup", response_model=UserResponse)
async def signup(user_data: UserSignup, db: Session = Depends(get_db)):
    """User registration endpoint"""
    normalized_email = user_data.email.strip().lower()
    if not normalized_email or "@" not in normalized_email:
        raise HTTPException(status_code=400, detail="Valid email address is required")
    if len(user_data.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long")

    first_name = user_data.first_name.strip()
    last_name = user_data.last_name.strip()
    if not first_name:
        raise HTTPException(status_code=400, detail="First name is required")

    existing_user = db.query(User).filter(func.lower(User.email) == normalized_email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="User already exists")

    user_id = f"user_{uuid.uuid4().hex[:12]}"
    hashed_password = hash_password(user_data.password)
    full_name = f"{first_name} {last_name}".strip()

    new_user = User(
        id=user_id,
        email=normalized_email,
        name=full_name,
        password_hash=hashed_password,
        role="customer",
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    access_token = create_access_token(data={"sub": user_id})

    return UserResponse(
        id=user_id,
        email=normalized_email,
        first_name=first_name,
        last_name=last_name,
        role="customer",
        access_token=access_token,
        token_type="bearer",
    )


@router.post("/login", response_model=UserResponse)
async def login(user_data: UserLogin, db: Session = Depends(get_db)):
    """User login endpoint"""
    try:
        normalized_email = user_data.email.strip().lower()
        user = db.query(User).filter(func.lower(User.email) == normalized_email).first()
        if not user or not verify_password(user_data.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid email or password")

        access_token = create_access_token(data={"sub": user.id})
        first_name, last_name = _split_name(user.name)

        return UserResponse(
            id=user.id,
            email=user.email,
            first_name=first_name,
            last_name=last_name,
            role=user.role,
            access_token=access_token,
            token_type="bearer",
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error during login: {str(e)}",
        )


@router.post("/logout")
async def logout():
    """User logout endpoint"""
    return {"message": "Successfully logged out"}


@router.get("/me", response_model=dict)
async def get_current_user(current_user_id: str = Depends(verify_token), db: Session = Depends(get_db)):
    """Get current user information"""
    try:
        user = db.query(User).filter(User.id == current_user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        first_name, last_name = _split_name(user.name)
        return {
            "id": user.id,
            "email": user.email,
            "first_name": first_name,
            "last_name": last_name,
            "role": user.role,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/me", response_model=dict)
async def update_current_user(
    profile: UserProfileUpdate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Update current user's profile name."""
    first_name = profile.first_name.strip()
    last_name = profile.last_name.strip()
    if not first_name:
        raise HTTPException(status_code=400, detail="First name is required")

    user = db.query(User).filter(User.id == current_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.name = f"{first_name} {last_name}".strip()
    user.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(user)

    return {
        "id": user.id,
        "email": user.email,
        "first_name": first_name,
        "last_name": last_name,
        "role": user.role,
    }


@router.post("/change-password")
async def change_password(
    payload: ChangePasswordRequest,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    """Change password for authenticated user."""
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")

    user = db.query(User).filter(User.id == current_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    user.password_hash = hash_password(payload.new_password)
    user.updated_at = datetime.utcnow()
    db.commit()
    return {"message": "Password updated successfully"}


@router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Create a password reset token for the user."""
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == normalized_email).first()
    if not user:
        return {"message": "If an account exists for that email, reset instructions have been generated."}

    token = secrets.token_urlsafe(16)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token=token,
            expires_at=datetime.utcnow() + timedelta(minutes=30),
            used=False,
        )
    )
    db.commit()
    return {
        "message": "Password reset code generated. Use the code below to reset your password.",
        "reset_token": token,
    }


@router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Reset password using a valid reset token."""
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    reset_row = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token == payload.token.strip(),
            PasswordResetToken.used == False,  # noqa: E712
        )
        .first()
    )
    if not reset_row or reset_row.expires_at < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    user = db.query(User).filter(User.id == reset_row.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.password_hash = hash_password(payload.new_password)
    user.updated_at = datetime.utcnow()
    reset_row.used = True
    db.commit()
    return {"message": "Password has been reset successfully"}


# Saved Addresses CRUD
@router.get("/addresses", response_model=List[AddressResponse])
async def list_addresses(
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(UserAddress)
        .filter(UserAddress.user_id == current_user_id)
        .order_by(UserAddress.is_default.desc(), UserAddress.created_at.desc())
        .all()
    )
    return [
        AddressResponse(
            id=r.id,
            label=r.label,
            first_name=r.first_name,
            last_name=r.last_name,
            phone=r.phone,
            address=r.address,
            city=r.city,
            state=r.state,
            zip_code=r.zip_code,
            country=r.country,
            is_default=r.is_default,
        )
        for r in rows
    ]


@router.post("/addresses", response_model=AddressResponse)
async def create_address(
    payload: AddressCreate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    existing_count = db.query(UserAddress).filter(UserAddress.user_id == current_user_id).count()
    is_default = payload.is_default or existing_count == 0
    if is_default:
        db.query(UserAddress).filter(UserAddress.user_id == current_user_id).update({"is_default": False})

    row = UserAddress(
        user_id=current_user_id,
        label=payload.label.strip() or "Home",
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        phone=payload.phone.strip(),
        address=payload.address.strip(),
        city=payload.city.strip(),
        state=payload.state.strip(),
        zip_code=payload.zip_code.strip(),
        country=payload.country.strip() or "India",
        is_default=is_default,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return AddressResponse(
        id=row.id,
        label=row.label,
        first_name=row.first_name,
        last_name=row.last_name,
        phone=row.phone,
        address=row.address,
        city=row.city,
        state=row.state,
        zip_code=row.zip_code,
        country=row.country,
        is_default=row.is_default,
    )


@router.put("/addresses/{address_id}", response_model=AddressResponse)
async def update_address(
    address_id: int,
    payload: AddressCreate,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    row = (
        db.query(UserAddress)
        .filter(UserAddress.id == address_id, UserAddress.user_id == current_user_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Address not found")

    if payload.is_default:
        db.query(UserAddress).filter(UserAddress.user_id == current_user_id).update({"is_default": False})

    row.label = payload.label.strip() or "Home"
    row.first_name = payload.first_name.strip()
    row.last_name = payload.last_name.strip()
    row.phone = payload.phone.strip()
    row.address = payload.address.strip()
    row.city = payload.city.strip()
    row.state = payload.state.strip()
    row.zip_code = payload.zip_code.strip()
    row.country = payload.country.strip() or "India"
    row.is_default = payload.is_default

    db.commit()
    db.refresh(row)
    return AddressResponse(
        id=row.id,
        label=row.label,
        first_name=row.first_name,
        last_name=row.last_name,
        phone=row.phone,
        address=row.address,
        city=row.city,
        state=row.state,
        zip_code=row.zip_code,
        country=row.country,
        is_default=row.is_default,
    )


@router.delete("/addresses/{address_id}")
async def delete_address(
    address_id: int,
    current_user_id: str = Depends(verify_token),
    db: Session = Depends(get_db),
):
    row = (
        db.query(UserAddress)
        .filter(UserAddress.id == address_id, UserAddress.user_id == current_user_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Address not found")

    db.delete(row)
    db.commit()
    return {"message": "Address deleted"}


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(current_user_id: str = Depends(verify_token)):
    """Refresh access token"""
    try:
        access_token = create_access_token(data={"sub": current_user_id})
        return TokenResponse(access_token=access_token, token_type="bearer")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

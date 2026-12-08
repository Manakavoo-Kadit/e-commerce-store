from fastapi import HTTPException
from sqlalchemy import create_engine, text, inspect
from sqlalchemy.orm import sessionmaker
from app.models import Base
from dotenv import load_dotenv
import os

load_dotenv()

# Database URL
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:password@localhost:5432/ecommerce")

# Create engine with connection pool settings for Cloud Run / Postgres or SQLite
try:
    if DATABASE_URL.startswith("sqlite"):
        engine = create_engine(
            DATABASE_URL,
            connect_args={"check_same_thread": False},
            echo=False,
        )
    else:
        engine = create_engine(
            DATABASE_URL,
            pool_pre_ping=True,
            pool_recycle=300,
            connect_args={"connect_timeout": 5},
            echo=False,
            pool_size=5,
            max_overflow=10,
        )
    print("✅ Database engine created (connection will be tested on first use)", flush=True)
except Exception as e:
    print(f"⚠️ Warning: Could not create database engine: {e}", flush=True)
    engine = None

# Create session factory (only if engine exists)
if engine:
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
else:
    SessionLocal = None


def get_db():
    """Dependency to get database session"""
    if engine is None or SessionLocal is None:
        error_msg = "Database not configured. Please set DATABASE_URL environment variable."
        print(f"❌ {error_msg}", flush=True)
        raise HTTPException(status_code=503, detail=error_msg)

    db = SessionLocal()
    try:
        yield db
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        print(f"❌ Database session error: {str(e)}", flush=True)
        db.rollback()
        raise
    finally:
        db.close()


def _ensure_table_columns(target_engine):
    """Idempotently add new columns to existing tables without breaking existing deployments."""
    try:
        inspector = inspect(target_engine)
        table_names = set(inspector.get_table_names())
        is_sqlite = target_engine.dialect.name == "sqlite"
        json_type = "TEXT" if is_sqlite else "JSONB"

        migrations = {
            "orders": [
                ("discount", "FLOAT DEFAULT 0.0"),
                ("promo_code", "VARCHAR"),
                ("payment_method", "VARCHAR DEFAULT 'credit_card'"),
                ("notes", "TEXT"),
                ("return_reason", "TEXT"),
                ("return_requested_at", "TIMESTAMP"),
            ],
            "products": [
                ("mrp", "FLOAT"),
                ("brand", "VARCHAR"),
                ("images", json_type),
                ("variants", json_type),
                ("specifications", json_type),
                ("tags", json_type),
                ("warranty", "VARCHAR"),
                ("return_policy", "VARCHAR"),
            ],
        }

        with target_engine.begin() as conn:
            for table, cols in migrations.items():
                if table not in table_names:
                    continue
                existing_cols = {col["name"] for col in inspector.get_columns(table)}
                for col_name, col_def in cols:
                    if col_name not in existing_cols:
                        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}"))
    except Exception as e:
        print(f"⚠️ Warning: Could not migrate table columns: {e}", flush=True)


def create_tables():
    """Create all tables and apply safe column migrations."""
    if engine is None:
        print("⚠️ Warning: Database engine not available, skipping table creation", flush=True)
        return
    try:
        Base.metadata.create_all(bind=engine)
        _ensure_table_columns(engine)
        print("✅ Database tables created successfully", flush=True)
    except Exception as e:
        print(f"⚠️ Warning: Could not create tables: {e}", flush=True)

def init_db():
    """Initialize database with sample data - non-blocking"""
    if engine is None or SessionLocal is None:
        print("⚠️ Warning: Database not configured, skipping initialization", flush=True)
        return
    
    try:
        create_tables()
    except Exception as e:
        print(f"⚠️ Warning: Table creation failed: {e}", flush=True)
        return  # Don't block startup
    
    try:
        # Import here to avoid circular imports
        from app.routers.products import mock_products
        from passlib.context import CryptContext
        
        pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
        
        db = SessionLocal()
        
        try:
            # Check if data already exists
            from app.models import Product, User
            
            if db.query(Product).count() == 0:
                # Add sample products with rich metadata (rating starts at 0.0 until real reviews exist)
                for product_data in mock_products:
                    product = Product(
                        id=product_data["id"],
                        name=product_data["name"],
                        description=product_data["description"],
                        price=product_data["price"],
                        mrp=product_data.get("mrp"),
                        brand=product_data.get("brand"),
                        category=product_data["category"],
                        image_url=product_data["image_url"],
                        images=product_data.get("images"),
                        variants=product_data.get("variants"),
                        specifications=product_data.get("specifications"),
                        tags=product_data.get("tags"),
                        warranty=product_data.get("warranty"),
                        return_policy=product_data.get("return_policy"),
                        stock=product_data["stock"],
                        rating=0.0
                    )
                    db.add(product)
            
            if db.query(User).count() == 0:
                # Add sample users with hashed passwords
                sample_users = [
                    {
                        "id": "admin_1",
                        "email": "admin@ecommerce.com",
                        "name": "Admin User",
                        "password": "admin123",
                        "role": "admin"
                    },
                    {
                        "id": "user_1", 
                        "email": "test@example.com",
                        "name": "Test User",
                        "password": "password",
                        "role": "customer"
                    }
                ]
                
                for user_data in sample_users:
                    try:
                        # Ensure password is a string
                        password_str = str(user_data["password"])
                        # Truncate to 72 bytes if needed (bcrypt limit)
                        # Convert to bytes, truncate, then back to string
                        password_bytes = password_str.encode('utf-8')
                        if len(password_bytes) > 72:
                            password_bytes = password_bytes[:72]
                            password_str = password_bytes.decode('utf-8', errors='ignore')
                        
                        # Hash the password - ensure it's not longer than 72 bytes
                        # Double-check byte length before hashing
                        password_bytes_check = password_str.encode('utf-8')
                        if len(password_bytes_check) > 72:
                            password_str = password_bytes_check[:72].decode('utf-8', errors='ignore')
                        
                        # Hash the password
                        password_hash = pwd_context.hash(password_str)
                        
                        user = User(
                            id=user_data["id"],
                            email=user_data["email"],
                            name=user_data["name"],
                            password_hash=password_hash,
                            role=user_data["role"]
                        )
                        db.add(user)
                        print(f"✅ User '{user_data['email']}' added.", flush=True)
                    except ValueError as ve:
                        # Handle bcrypt password length error specifically
                        if "password cannot be longer than 72 bytes" in str(ve):
                            print(f"⚠️ Password for {user_data['email']} too long, skipping...", flush=True)
                        else:
                            print(f"❌ Error adding user '{user_data['email']}': {ve}", flush=True)
                            import traceback
                            traceback.print_exc()
                        # Continue with next user
                        continue
                    except Exception as e:
                        print(f"❌ Error adding user '{user_data['email']}': {e}", flush=True)
                        import traceback
                        traceback.print_exc()
                        # Continue with next user
                        continue
            
            db.commit()
            print("✅ Database initialized with sample data", flush=True)
            
        except Exception as e:
            print(f"❌ Error initializing database: {e}", flush=True)
            import traceback
            traceback.print_exc()
            db.rollback()
        finally:
            db.close()
    except Exception as e:
        print(f"⚠️ Warning: Database initialization failed: {e}", flush=True)
        import traceback
        traceback.print_exc()
        # Don't raise - allow app to start

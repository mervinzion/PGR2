# File: D:\1.magic_eraiser\server\db\user_api.py
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from typing import Optional
import psycopg2
from passlib.context import CryptContext
import json

app = FastAPI(title="PixIt User API")

# CORS middleware to allow requests from the frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For production, replace with frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Database connection parameters
DB_PARAMS = {
    "host": "localhost",
    "port": "5432",
    "user": "postgres",  # Confirmed username
    "password": "root",  # Replace with your actual PostgreSQL password
    "database": "Pix_it_1"  # Confirmed database name with capital P
}

# Request models
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    user_name: Optional[str] = None

class GoogleUser(BaseModel):
    email: EmailStr
    name: str
    picture: Optional[str] = None
    email_verified: bool = True

# Database helper functions
def get_db_connection():
    """Create and return a new database connection"""
    try:
        conn = psycopg2.connect(**DB_PARAMS)
        return conn
    except Exception as e:
        print(f"Database connection error: {e}")
        raise HTTPException(status_code=500, detail=f"Database connection error: {str(e)}")

def check_user_exists(email):
    """Check if a user with the given email already exists"""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        cursor.execute('SELECT id FROM "User" WHERE email = %s', (email,))
        user = cursor.fetchone()
        return user is not None
    finally:
        cursor.close()
        conn.close()

def create_user(email, user_name, password_hash=None):
    """Create a new user in the database"""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        # Skip setting the timestamp - let the database handle it
        cursor.execute(
            'INSERT INTO "User" ("User Name", email, password_hash) VALUES (%s, %s, %s) RETURNING id',
            (user_name, email, password_hash)
        )
        user_id = cursor.fetchone()[0]
        conn.commit()
        return user_id
    except Exception as e:
        conn.rollback()
        print(f"Error creating user: {e}")
        raise HTTPException(status_code=500, detail=f"Error creating user: {str(e)}")
    finally:
        cursor.close()
        conn.close()

def get_user_data(user_id):
    """Get user data by ID"""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        cursor.execute('SELECT id, "User Name", email, tokens FROM "User" WHERE id = %s', (user_id,))
        user = cursor.fetchone()
        if user:
            return {
                "id": user[0],
                "user_name": user[1],
                "email": user[2],
                "tokens": user[3] or 50  # Use default 50 if NULL
            }
        return None
    finally:
        cursor.close()
        conn.close()

# API endpoints
@app.post("/register", status_code=201)
async def register_user(user: UserRegister):
    # Check if user already exists
    if check_user_exists(user.email):
        raise HTTPException(status_code=400, detail="User with this email already exists")
    
    # Set default username if not provided
    if not user.user_name:
        user.user_name = user.email.split('@')[0]
    
    # Hash the password
    hashed_password = pwd_context.hash(user.password)
    
    # Create the user
    user_id = create_user(user.email, user.user_name, hashed_password)
    
    # Return the created user
    user_data = get_user_data(user_id)
    return {"message": "User registered successfully", "user": user_data}

@app.post("/google-auth", status_code=201)
async def google_auth(user: GoogleUser):
    # Debug: print received data
    try:
        print(f"Received Google user data: {user.model_dump()}")
    except AttributeError:
        print(f"Received Google user data: {user.dict()}")
    
    try:
        # Check if user already exists
        if check_user_exists(user.email):
            # Get existing user data
            conn = get_db_connection()
            cursor = conn.cursor()
            try:
                cursor.execute('SELECT id FROM "User" WHERE email = %s', (user.email,))
                user_id = cursor.fetchone()[0]
                user_data = get_user_data(user_id)
                print(f"Existing user found, returning user data: {user_data}")
                return {"message": "User login successful", "user": user_data}
            finally:
                cursor.close()
                conn.close()
        
        # User doesn't exist, create new user with null password_hash
        print(f"Creating new user with email: {user.email}, name: {user.name}")
        user_id = create_user(user.email, user.name, None)
        
        # Return the created user
        user_data = get_user_data(user_id)
        print(f"New user created, returning user data: {user_data}")
        return {"message": "Google user registered successfully", "user": user_data}
    except Exception as e:
        print(f"Error in google_auth: {e}")
        # Return a more detailed error
        raise HTTPException(status_code=500, detail=f"Error during Google authentication: {str(e)}")

@app.get("/users/{user_id}")
async def get_user(user_id: int):
    user_data = get_user_data(user_id)
    if not user_data:
        raise HTTPException(status_code=404, detail="User not found")
    return user_data

@app.post("/debug-log")
async def debug_log(data: dict):
    """Endpoint to receive and log data from the frontend for debugging"""
    print(f"Debug data received: {json.dumps(data, indent=2)}")
    return {"status": "Logged successfully"}

if __name__ == "__main__":
    import uvicorn
    print("Starting PixIt User API...")
    uvicorn.run(app, host="0.0.0.0", port=8000)
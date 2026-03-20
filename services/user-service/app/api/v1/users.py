from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from app.database import get_db
from app.models.users import User, Role, UserRole
from app.schemas.user import UserResponse, RoleSchema
from app.api.v1.auth import oauth2_scheme

router = APIRouter()

@router.get("/", response_model=List[UserResponse])
async def get_users(db: AsyncSession = Depends(get_db)):
    # This should include RBAC checks in a real scenario
    result = await db.execute(select(User))
    users = result.scalars().all()
    return users

@router.get("/me", response_model=UserResponse)
async def get_current_user(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)):
    # In a real app, you'd decode the token and fetch the user
    # For now, simplify or implement the decoder
    raise HTTPException(status_code=501, detail="Not implemented yet")

@router.get("/{user_id}", response_model=UserResponse)
async def get_user(user_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

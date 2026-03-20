from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from sqlalchemy.orm import selectinload
from app.database import get_db
from app.models.users import User, Role, UserRole, Organisation
from app.schemas.user import UserCreate, UserLogin, Token, UserResponse, LoginResponse
from app.utils.security import verify_password, create_access_token, get_password_hash
import uuid
import re
import logging

router = APIRouter()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/login")

@router.post("/login", response_model=LoginResponse)
async def login(user_credentials: UserLogin, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .where(User.email == user_credentials.email)
    )
    user = result.scalar_one_or_none()

    if not user or not verify_password(user_credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Flatten roles for the response
    user_role_names = [ur.role.id for ur in user.user_roles if ur.role]
    
    user_response = UserResponse.model_validate(user)
    user_response.roles = user_role_names

    access_token = create_access_token(data={
        "sub": user.id, 
        "email": user.email, 
        "org_id": user.org_id,
        "roles": user_role_names
    })
    
    return {
        "access_token": access_token, 
        "token_type": "bearer",
        "user": user_response
    }

@router.get("/me", response_model=UserResponse)
async def get_me(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)):
    from jose import jwt
    from app.config import settings
    
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except Exception:
        raise HTTPException(status_code=401, detail="Could not validate credentials")
        
    result = await db.execute(
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
        
    # Flatten roles
    user_response = UserResponse.model_validate(user)
    user_response.roles = [ur.role.id for ur in user.user_roles if ur.role]
    return user_response

@router.post("/signup", response_model=UserResponse)
async def signup(user_in: UserCreate, db: AsyncSession = Depends(get_db)):
    logger = logging.getLogger(__name__)
    logger.info(f"Signup attempt started for email: {user_in.email}, organization: {user_in.org_id}")
    
    try:
        # 1. Check if user exists
        logger.debug("Step 1: Checking if user already exists")
        result = await db.execute(select(User).where(User.email == user_in.email))
        if result.scalar_one_or_none():
            logger.warning(f"Signup failed: Email already registered: {user_in.email}")
            raise HTTPException(status_code=400, detail="Email already registered")

        # 2. Normalize org_id
        logger.debug("Step 2: Normalizing organization ID")
        if user_in.org_id:
            org_id = re.sub(r'[^a-zA-Z0-9_-]', '', user_in.org_id.upper().replace(' ', '_'))
            if len(org_id) > 50:
                org_id = org_id[:50]
            logger.info(f"Normalized org_id: '{user_in.org_id}' -> '{org_id}'")
        else:
            org_id = f"ORG_{str(uuid.uuid4())[:8].upper()}"
            logger.info(f"Generated random org_id: {org_id}")
        
        # 3. Check/Create Organization
        logger.debug(f"Step 3: Checking if organization '{org_id}' exists")
        org_result = await db.execute(select(Organisation).where(Organisation.id == org_id))
        org = org_result.scalar_one_or_none()
        
        is_new_org = False
        if not org:
            logger.info(f"Creating new organization: {org_id}")
            org = Organisation(
                id=org_id,
                name=user_in.org_id or org_id,
                is_active=True
            )
            db.add(org)
            is_new_org = True
        else:
            logger.info(f"Using existing organization: {org_id}")

        # 4. Create User
        logger.debug("Step 4: Creating user record")
        new_user_id = str(uuid.uuid4())
        new_user = User(
            id=new_user_id,
            org_id=org_id,
            email=user_in.email,
            name=user_in.name,
            password_hash=get_password_hash(user_in.password),
            is_active=True,
            is_verified=False
        )
        db.add(new_user)
        
        # 5. Assign Role
        logger.debug(f"Step 5: Assigning user role. Requested: {user_in.role}")
        
        # Map UI roles to DB role IDs
        role_map = {
            "Admin": "r_org_admin",
            "Worker": "r_operator",
            "Viewer": "r_viewer",
            "Tester": "r_operator" # Fallback if Tester doesn't exist
        }
        
        target_role_id = role_map.get(user_in.role, "r_operator")
        
        # If it's a new org, ALWAYS make first user an Admin
        if is_new_org:
            logger.info(f"New organization detected. Forcing r_org_admin for first user.")
            target_role_id = "r_org_admin"
            
        logger.info(f"Assigning role '{target_role_id}' to user")
        
        # Verify role exists
        role_result = await db.execute(select(Role).where(Role.id == target_role_id))
        role_obj = role_result.scalar_one_or_none()
        
        if not role_obj:
            logger.warning(f"Role {target_role_id} not found, falling back to r_operator")
            target_role_id = "r_operator"
            role_result = await db.execute(select(Role).where(Role.id == target_role_id))
            role_obj = role_result.scalar_one_or_none()

        if role_obj:
            new_user_role = UserRole(
                id=str(uuid.uuid4()),
                user_id=new_user_id,
                role_id=target_role_id,
                org_id=org_id,
                is_active=True
            )
            db.add(new_user_role)
        else:
            logger.error("CRITICAL: No valid roles found in database!")

        # 6. Commit Transaction
        logger.info(f"Step 6: Committing transaction for user: {user_in.email}")
        await db.commit()
        
        # 7. Refresh and Return
        logger.debug("Step 7: Refreshing user object with roles")
        final_result = await db.execute(
            select(User)
            .options(selectinload(User.user_roles).selectinload(UserRole.role))
            .where(User.id == new_user_id)
        )
        new_user = final_result.scalar_one()
        
        user_response = UserResponse.model_validate(new_user)
        user_response.roles = [ur.role.id for ur in new_user.user_roles if ur.role]
        
        logger.info(f"User signup completed successfully for ID: {new_user.id}")
        return user_response

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"CRITICAL ERROR during signup for {user_in.email}: {str(e)}", exc_info=True)
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"An internal error occurred during signup: {str(e)}"
        )

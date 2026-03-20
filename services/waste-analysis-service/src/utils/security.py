"""
JWT Authentication for Waste Analysis Service
Extracts org_id from JWT token for multi-tenancy
"""
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
import os
import logging
from datetime import datetime, timedelta, timezone

logger = logging.getLogger(__name__)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/login")

# JWT Configuration (must match user-service)
SECRET_KEY = os.getenv("SECRET_KEY", "v3ry-s3cr3t-k3y-for-factory-ops-rbac-syst3m")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = 30


async def get_current_org_id(token: str = Depends(oauth2_scheme)) -> str:
    """
    Extract organization ID from JWT token
    
    Args:
        token: JWT token from Authorization header
        
    Returns:
        org_id: Organization identifier from token
        
    Raises:
        HTTPException: If token is invalid or org_id not found
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        org_id: str = payload.get("org_id")
        
        if org_id is None:
            logger.error("org_id not found in JWT token")
            raise credentials_exception
            
        logger.info(f"Extracted org_id from JWT: {org_id}")
        return org_id
        
    except JWTError as e:
        logger.error(f"JWT decode error: {e}")
        raise credentials_exception


def create_internal_token(org_id: str) -> str:
    """
    Generate a short-lived JWT token for internal service-to-service calls.
    
    Args:
        org_id: Organization identifier to include in the token
        
    Returns:
        token: Signed JWT token string
    """
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode = {
        "sub": "waste-analysis-service-internal",
        "org_id": org_id,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

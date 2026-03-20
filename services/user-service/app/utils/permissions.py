"""
Permission-based Authorization for RBAC
Checks if user has required permissions for actions
"""
from fastapi import Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database import get_db
from app.models.users import User, Role, Permission, RolePermission
from app.utils.security import oauth2_scheme
from jose import JWTError, jwt
from app.config import settings
import logging

logger = logging.getLogger(__name__)


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    """
    Get current authenticated user from JWT token
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    result = await db.execute(
        select(User).where(User.email == email)
    )
    user = result.scalar_one_or_none()
    
    if user is None:
        raise credentials_exception
    
    return user


async def check_permission(
    required_permission: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> User:
    """
    Check if user has required permission
    
    Args:
        required_permission: Permission code (e.g., 'device:edit', 'energy:reports:view')
        current_user: Current authenticated user
        db: Database session
        
    Raises:
        HTTPException: If user doesn't have permission
    """
    # Super Admin bypasses all checks
    if any(role.name == 'super_admin' for role in current_user.roles):
        logger.info(f"Super Admin {current_user.email} bypassing permission check: {required_permission}")
        return current_user
    
    # Get all permission codes for user's roles
    result = await db.execute(
        select(Permission.code)
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .join(Role, Role.id == RolePermission.role_id)
        .where(Role.id.in_([role.id for role in current_user.roles]))
    )
    
    user_permissions = set(row[0] for row in result.all())
    
    logger.info(f"User {current_user.email} has permissions: {user_permissions}")
    
    if required_permission not in user_permissions:
        logger.warning(
            f"Permission denied: User {current_user.email} lacks '{required_permission}'"
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": "PERMISSION_DENIED",
                "message": f"You don't have permission to perform this action",
                "required_permission": required_permission
            }
        )
    
    logger.info(f"Permission granted: {current_user.email} has '{required_permission}'")
    return current_user


# Permission dependency factories
def require_permission(permission_code: str):
    """
    Factory function to create permission dependency
    
    Usage:
        @router.get("/devices")
        async def list_devices(current_user: User = Depends(require_permission("device:list:view"))):
            ...
    """
    async def permission_dependency(
        current_user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db)
    ):
        return await check_permission(permission_code, current_user, db)
    
    return permission_dependency


# Pre-built permission dependencies for common actions
class Permissions:
    """Pre-defined permission dependencies"""
    
    # Energy Monitoring
    energy_dashboard_view = staticmethod(require_permission("energy:dashboard:view"))
    energy_reports_view = staticmethod(require_permission("energy:reports:view"))
    energy_reports_export = staticmethod(require_permission("energy:reports:export"))
    energy_reports_create = staticmethod(require_permission("energy:reports:create"))
    energy_thresholds_configure = staticmethod(require_permission("energy:thresholds:configure"))
    energy_cost_view = staticmethod(require_permission("energy:cost:view"))
    energy_tariff_configure = staticmethod(require_permission("energy:tariff:configure"))
    
    # Predictive Maintenance
    maintenance_health_view = staticmethod(require_permission("maintenance:health:view"))
    maintenance_alerts_view = staticmethod(require_permission("maintenance:alerts:view"))
    maintenance_alerts_acknowledge = staticmethod(require_permission("maintenance:alerts:acknowledge"))
    maintenance_work_orders_create = staticmethod(require_permission("maintenance:work_orders:create"))
    maintenance_work_orders_close = staticmethod(require_permission("maintenance:work_orders:close"))
    maintenance_models_configure = staticmethod(require_permission("maintenance:models:configure"))
    maintenance_predictions_view = staticmethod(require_permission("maintenance:predictions:view"))
    maintenance_schedule_configure = staticmethod(require_permission("maintenance:schedule:configure"))
    
    # Device Management
    device_list_view = staticmethod(require_permission("device:list:view"))
    device_edit = staticmethod(require_permission("device:edit"))
    device_delete = staticmethod(require_permission("device:delete"))
    device_sensors_configure = staticmethod(require_permission("device:sensors:configure"))
    device_history_view = staticmethod(require_permission("device:history:view"))
    device_control = staticmethod(require_permission("device:control"))
    
    # Alerts & Notifications
    alerts_rules_configure = staticmethod(require_permission("alerts:rules:configure"))
    alerts_notifications_configure = staticmethod(require_permission("alerts:notifications:configure"))
    alerts_escalation_configure = staticmethod(require_permission("alerts:escalation:configure"))
    alerts_snooze = staticmethod(require_permission("alerts:snooze"))
    
    # User Management
    user_create = staticmethod(require_permission("user:create"))
    user_edit = staticmethod(require_permission("user:edit"))
    user_delete = staticmethod(require_permission("user:delete"))
    user_roles_assign = staticmethod(require_permission("user:roles:assign"))
    user_password_reset = staticmethod(require_permission("user:password:reset"))
    user_audit_logs_view = staticmethod(require_permission("user:audit_logs:view"))
    user_api_keys_manage = staticmethod(require_permission("user:api_keys:manage"))

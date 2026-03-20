from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Integer, Text, Table
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base

class Organisation(Base):
    __tablename__ = "organisations"

    id = Column(String(50), primary_key=True)
    name = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=func.now(), nullable=False)
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now(), nullable=False)

    plants = relationship("Plant", back_populates="organisation")
    users = relationship("User", back_populates="organisation")
    roles = relationship("Role", back_populates="organisation")

class Plant(Base):
    __tablename__ = "plants"

    id = Column(String(50), primary_key=True)
    org_id = Column(String(50), ForeignKey("organisations.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(255), nullable=False)
    location = Column(String(255))
    timezone = Column(String(100), default="UTC")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=func.now(), nullable=False)

    organisation = relationship("Organisation", back_populates="plants")
    user_roles = relationship("UserRole", back_populates="plant")

class User(Base):
    __tablename__ = "users"

    id = Column(String(50), primary_key=True)
    org_id = Column(String(50), ForeignKey("organisations.id", ondelete="CASCADE"), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    name = Column(String(100), nullable=False)
    password_hash = Column(String(255))
    avatar_url = Column(String(500))
    phone = Column(String(20))
    is_active = Column(Boolean, default=True, nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    mfa_enabled = Column(Boolean, default=False, nullable=False)
    mfa_secret = Column(String(255))
    last_login = Column(DateTime)
    password_reset_token = Column(String(255))
    token_expires_at = Column(DateTime)
    created_at = Column(DateTime, default=func.now(), nullable=False)
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now(), nullable=False)

    organisation = relationship("Organisation", back_populates="users")
    user_roles = relationship("UserRole", back_populates="user", foreign_keys="[UserRole.user_id]")

class Role(Base):
    __tablename__ = "roles"

    id = Column(String(50), primary_key=True)
    org_id = Column(String(50), ForeignKey("organisations.id", ondelete="CASCADE"), nullable=True)
    name = Column(String(100), nullable=False)
    display_name = Column(String(100))
    description = Column(Text)
    level = Column(Integer, nullable=False)
    is_system_role = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=func.now(), nullable=False)

    organisation = relationship("Organisation", back_populates="roles")
    role_permissions = relationship("RolePermission", back_populates="role")
    user_roles = relationship("UserRole", back_populates="role")

class Permission(Base):
    __tablename__ = "permissions"

    id = Column(String(50), primary_key=True)
    code = Column(String(100), unique=True, nullable=False, index=True)
    module = Column(String(50), nullable=False)
    resource = Column(String(50), nullable=False)
    action = Column(String(50), nullable=False)
    description = Column(Text)
    is_active = Column(Boolean, default=True, nullable=False)

    role_permissions = relationship("RolePermission", back_populates="permission")

class RolePermission(Base):
    __tablename__ = "role_permissions"

    role_id = Column(String(50), ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True)
    permission_id = Column(String(50), ForeignKey("permissions.id", ondelete="CASCADE"), primary_key=True)
    granted_by = Column(String(50), ForeignKey("users.id", ondelete="SET NULL"))
    granted_at = Column(DateTime, default=func.now(), nullable=False)

    role = relationship("Role", back_populates="role_permissions")
    permission = relationship("Permission", back_populates="role_permissions")

class UserRole(Base):
    __tablename__ = "user_roles"

    id = Column(String(50), primary_key=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role_id = Column(String(50), ForeignKey("roles.id", ondelete="CASCADE"), nullable=False)
    org_id = Column(String(50), ForeignKey("organisations.id", ondelete="CASCADE"), nullable=False)
    plant_id = Column(String(50), ForeignKey("plants.id", ondelete="CASCADE"))
    assigned_by = Column(String(50), ForeignKey("users.id", ondelete="SET NULL"))
    assigned_at = Column(DateTime, default=func.now(), nullable=False)
    expires_at = Column(DateTime)
    is_active = Column(Boolean, default=True, nullable=False)

    user = relationship("User", back_populates="user_roles", foreign_keys=[user_id])
    role = relationship("Role", back_populates="user_roles")
    plant = relationship("Plant", back_populates="user_roles")

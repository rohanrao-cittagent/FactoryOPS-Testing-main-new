-- ============================================================
-- USER MANAGEMENT MODULE - COMPLETE SQL DDL
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_unicode_ci
-- ============================================================

CREATE DATABASE IF NOT EXISTS energy_user_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE energy_user_db;

-- ------------------------------------------------------------
-- 1. ORGANISATIONS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS organisations (
    id          VARCHAR(50)                             NOT NULL,
    name        VARCHAR(255)                            NOT NULL,
    is_active   BOOL                                    NOT NULL DEFAULT TRUE,
    created_at  DATETIME                                NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME                                NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX       idx_organisations_active  (is_active)

) ENGINE=InnoDB CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- 2. PLANTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS plants (
    id          VARCHAR(50)     NOT NULL,
    org_id      VARCHAR(50)     NOT NULL,
    name        VARCHAR(255)    NOT NULL,
    location    VARCHAR(255)    NULL,
    timezone    VARCHAR(100)    NULL DEFAULT 'UTC',
    is_active   BOOL            NOT NULL DEFAULT TRUE,
    created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    CONSTRAINT fk_plants_org_id
        FOREIGN KEY (org_id) REFERENCES organisations (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_plants_org_id   (org_id),
    INDEX idx_plants_is_active (is_active)

) ENGINE=InnoDB CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- 3. USERS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id                    VARCHAR(50)     NOT NULL,
    org_id                VARCHAR(50)     NOT NULL,
    email                 VARCHAR(255)    NOT NULL,
    name                  VARCHAR(100)    NOT NULL,
    password_hash         VARCHAR(255)    NULL,
    avatar_url            VARCHAR(500)    NULL,
    phone                 VARCHAR(20)     NULL,
    is_active             BOOL            NOT NULL DEFAULT TRUE,
    is_verified           BOOL            NOT NULL DEFAULT FALSE,
    mfa_enabled           BOOL            NOT NULL DEFAULT FALSE,
    mfa_secret            VARCHAR(255)    NULL,
    last_login            DATETIME        NULL,
    password_reset_token  VARCHAR(255)    NULL,
    token_expires_at      DATETIME        NULL,
    created_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE  KEY uq_users_email            (email),

    CONSTRAINT fk_users_org_id
        FOREIGN KEY (org_id) REFERENCES organisations (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_users_org_id    (org_id),
    INDEX idx_users_is_active  (is_active),
    INDEX idx_users_is_verified (is_verified)

) ENGINE=InnoDB CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- 4. ROLES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
    id              VARCHAR(50)     NOT NULL,
    org_id          VARCHAR(50)     NULL,        -- NULL = system-wide role
    name            VARCHAR(100)    NOT NULL,
    display_name    VARCHAR(100)    NULL,
    description     TEXT            NULL,
    level           INT             NOT NULL,
    is_system_role  BOOL            NOT NULL DEFAULT FALSE,
    is_active       BOOL            NOT NULL DEFAULT TRUE,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    CONSTRAINT fk_roles_org_id
        FOREIGN KEY (org_id) REFERENCES organisations (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_roles_org_id        (org_id),
    INDEX idx_roles_level         (level),
    INDEX idx_roles_is_system_role (is_system_role)

) ENGINE=InnoDB CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- 5. PERMISSIONS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS permissions (
    id           VARCHAR(50)     NOT NULL,
    code         VARCHAR(100)    NOT NULL,   -- e.g. energy:dashboard:view
    module       VARCHAR(50)     NOT NULL,   -- e.g. energy
    resource     VARCHAR(50)     NOT NULL,   -- e.g. dashboard
    action       VARCHAR(50)     NOT NULL,   -- e.g. view
    description  TEXT            NULL,
    is_active    BOOL            NOT NULL DEFAULT TRUE,

    PRIMARY KEY (id),
    UNIQUE  KEY uq_permissions_code    (code),
    INDEX       idx_permissions_module (module),
    INDEX       idx_permissions_action (action)

) ENGINE=InnoDB CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- 6. ROLE_PERMISSIONS  (junction: roles ↔ permissions)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id        VARCHAR(50)     NOT NULL,
    permission_id  VARCHAR(50)     NOT NULL,
    granted_by     VARCHAR(50)     NULL,
    granted_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (role_id, permission_id),

    CONSTRAINT fk_role_permissions_role_id
        FOREIGN KEY (role_id) REFERENCES roles (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_role_permissions_permission_id
        FOREIGN KEY (permission_id) REFERENCES permissions (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_role_permissions_granted_by
        FOREIGN KEY (granted_by) REFERENCES users (id)
        ON DELETE SET NULL ON UPDATE CASCADE,

    INDEX idx_role_permissions_permission_id (permission_id)

) ENGINE=InnoDB CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- 7. USER_ROLES  (junction: users ↔ roles, scoped to plant)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_roles (
    id           VARCHAR(50)     NOT NULL,
    user_id      VARCHAR(50)     NOT NULL,
    role_id      VARCHAR(50)     NOT NULL,
    org_id       VARCHAR(50)     NOT NULL,
    plant_id     VARCHAR(50)     NULL,        -- NULL = all plants
    assigned_by  VARCHAR(50)     NULL,
    assigned_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at   DATETIME        NULL,        -- NULL = permanent
    is_active    BOOL            NOT NULL DEFAULT TRUE,

    PRIMARY KEY (id),

    CONSTRAINT fk_user_roles_user_id
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_user_roles_role_id
        FOREIGN KEY (role_id) REFERENCES roles (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_user_roles_org_id
        FOREIGN KEY (org_id) REFERENCES organisations (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_user_roles_plant_id
        FOREIGN KEY (plant_id) REFERENCES plants (id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_user_roles_assigned_by
        FOREIGN KEY (assigned_by) REFERENCES users (id)
        ON DELETE SET NULL ON UPDATE CASCADE,

    INDEX idx_user_roles_user_id   (user_id),
    INDEX idx_user_roles_role_id   (role_id),
    INDEX idx_user_roles_org_id    (org_id),
    INDEX idx_user_roles_plant_id  (plant_id),
    INDEX idx_user_roles_is_active (is_active)

) ENGINE=InnoDB CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

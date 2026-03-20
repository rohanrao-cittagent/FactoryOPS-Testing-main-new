-- Reset password for test user
USE energy_user_db;

-- Set password to 'password123' using bcrypt
UPDATE users 
SET password_hash = '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.XdGmXUfP5rWjcu' 
WHERE email = 'rohanrao007@gmail.com';

SELECT email, name, org_id FROM users WHERE email = 'rohanrao007@gmail.com';

USE energy_user_db;

-- Generate fresh bcrypt hash for 'password123'
-- Reset ALL user passwords to 'password123' for testing

UPDATE users 
SET password_hash = '$2b$12$W2wU1AFzNoNYPLwPRki4X.nJ6s3WpwWBNuy3Brv6FntE.FjrU4dZq' 
WHERE email IN (
    'rohanrao007@gmail.com',
    'rohanrao273@gmail.com',
    'rohanrao11124@gmail.com'
);

-- Verify all users have valid hashes
SELECT email, name, org_id, LEFT(password_hash, 25) as hash_start FROM users;

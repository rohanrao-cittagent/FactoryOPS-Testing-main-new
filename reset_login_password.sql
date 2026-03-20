USE energy_user_db;

-- Reset password for MTECHPVT user to 'password123'
UPDATE users 
SET password_hash = '$2b$12$W2wU1AFzNoNYPLwPRki4X.nJ6s3WpwWBNuy3Brv6FntE.FjrU4dZq' 
WHERE email = 'rohanrao007@gmail.com';

-- Verify the update
SELECT email, name, org_id, 
       LEFT(password_hash, 20) as hash_start 
FROM users 
WHERE email = 'rohanrao007@gmail.com';

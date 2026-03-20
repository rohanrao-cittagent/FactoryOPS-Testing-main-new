USE energy_user_db;
UPDATE users 
SET password_hash = '$2b$12$.fRo5haZTpbYdiQJOKy7OeFjRH0I/z5koKXxRe9VjF3uGOw7XV.dq' 
WHERE email = 'rohanrao007@gmail.com';
SELECT email, name, org_id FROM users WHERE email = 'rohanrao007@gmail.com';

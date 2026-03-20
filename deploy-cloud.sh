#!/bin/bash
# ============================================================
# FACTORYOPS CLOUD DEPLOYMENT SCRIPT - AWS EC2
# ============================================================
# This script sets up the entire platform on AWS EC2
# ============================================================

set -e

echo "🚀 Starting FactoryOps Cloud Deployment..."

# ------------------------------------------------------------
# 1. UPDATE SYSTEM & INSTALL DOCKER
# ------------------------------------------------------------
echo "📦 Installing dependencies..."
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io docker-compose curl git

# Start and enable Docker
sudo systemctl start docker
sudo systemctl enable docker
sudo usermod -aG docker $USER

echo "✅ Docker installed successfully"

# ------------------------------------------------------------
# 2. CLONE REPOSITORY
# ------------------------------------------------------------
echo "📥 Cloning repository..."
cd /home/ubuntu
git clone <YOUR_GITHUB_REPO_URL> factoryops
cd factoryops

# ------------------------------------------------------------
# 3. CONFIGURE ENVIRONMENT
# ------------------------------------------------------------
echo "⚙️ Configuring environment..."

# Copy example env file
cp .env.example .env

# Generate secure passwords
MYSQL_ROOT_PASSWORD=$(openssl rand -base64 32)
MYSQL_PASSWORD=$(openssl rand -base64 24)
JWT_SECRET=$(openssl rand -hex 32)

# Update .env with production values
sed -i "s/MYSQL_ROOT_PASSWORD=rootpassword/MYSQL_ROOT_PASSWORD=$MYSQL_ROOT_PASSWORD/" .env
sed -i "s/MYSQL_PASSWORD=energy/MYSQL_PASSWORD=$MYSQL_PASSWORD/" .env
sed -i "s/JWT_SECRET=.*/JWT_SECRET=$JWT_SECRET/" .env

# Set production-specific settings
echo "
# Production Settings
ENVIRONMENT=production
LOG_LEVEL=INFO
CORS_ORIGINS=[\"https://your-domain.com\"]
FRONTEND_URL=https://your-domain.com
BACKEND_URL=https://api.your-domain.com
" >> .env

echo "✅ Environment configured"

# ------------------------------------------------------------
# 4. SETUP MYSQL DATABASE
# ------------------------------------------------------------
echo "🗄️ Setting up MySQL..."

# Start MySQL first
docker-compose up -d energy_mysql
sleep 30

# Initialize databases
docker exec energy_mysql mysql -u root -p$MYSQL_ROOT_PASSWORD -e "
CREATE DATABASE IF NOT EXISTS energy_device_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_rule_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_analytics_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_user_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_reporting_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON *.* TO 'energy'@'%';
FLUSH PRIVILEGES;
"

# Run schema migrations
docker exec -i energy_mysql mysql -u root -p$MYSQL_ROOT_PASSWORD energy_user_db < db/user_management.sql
docker exec -i energy_mysql mysql -u root -p$MYSQL_ROOT_PASSWORD energy_user_db < db/seed_rbac.sql

echo "✅ MySQL initialized"

# ------------------------------------------------------------
# 5. START ALL SERVICES
# ------------------------------------------------------------
echo "🔧 Starting all services..."
docker-compose up -d

# Wait for services to be healthy
echo "⏳ Waiting for services to start..."
sleep 30

# Check health
docker-compose ps

echo "✅ All services started"

# ------------------------------------------------------------
# 6. SETUP NGINX REVERSE PROXY (OPTIONAL)
# ------------------------------------------------------------
read -p "Do you want to set up Nginx reverse proxy with SSL? (y/n): " setup_nginx

if [ "$setup_nginx" = "y" ]; then
    echo "🌐 Setting up Nginx..."
    
    # Install Nginx
    sudo apt install -y nginx
    
    # Create Nginx config
    sudo tee /etc/nginx/sites-available/factoryops > /dev/null <<EOF
server {
    listen 80;
    server_name your-domain.com www.your-domain.com;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    }
    
    location /api/ {
        proxy_pass http://localhost:8000/;
        proxy_http_version 1.1;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header Host \$http_host;
    }
}
EOF
    
    # Enable site
    sudo ln -s /etc/nginx/sites-available/factoryops /etc/nginx/sites-enabled/
    sudo nginx -t
    sudo systemctl restart nginx
    
    echo "✅ Nginx configured"
    echo "📝 Next: Install SSL certificate with Certbot"
fi

# ------------------------------------------------------------
# 7. SETUP AUTO-START ON BOOT
# ------------------------------------------------------------
echo "🔄 Setting up auto-start..."

# Create systemd service
sudo tee /etc/systemd/system/factoryops.service > /dev/null <<EOF
[Unit]
Description=FactoryOps Platform
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/home/ubuntu/factoryops
ExecStart=/usr/bin/docker-compose up -d
ExecStop=/usr/bin/docker-compose down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable factoryops

echo "✅ Auto-start configured"

# ------------------------------------------------------------
# 8. DISPLAY DEPLOYMENT INFO
# ------------------------------------------------------------
echo ""
echo "======================================================"
echo "🎉 DEPLOYMENT COMPLETE!"
echo "======================================================"
echo ""
echo "Platform Status:"
docker-compose ps
echo ""
echo "Access Points:"
echo "  - Frontend: http://$(curl -s ifconfig.me):3000"
echo "  - Backend API: http://$(curl -s ifconfig.me):8000"
echo ""
echo "Important Credentials (SAVE THESE):"
echo "  - MySQL Root Password: $MYSQL_ROOT_PASSWORD"
echo "  - MySQL User Password: $MYSQL_PASSWORD"
echo "  - JWT Secret: $JWT_SECRET"
echo ""
echo "Next Steps:"
echo "  1. Update DNS records to point to this server"
echo "  2. Install SSL certificate: sudo certbot --nginx"
echo "  3. Configure security groups in AWS Console"
echo "  4. Set up monitoring and backups"
echo "  5. Update CORS_ORIGINS in .env with your domain"
echo ""
echo "Logs:"
echo "  - View all: docker-compose logs -f"
echo "  - UI only: docker-compose logs -f ui"
echo "  - Device service: docker-compose logs -f device-service"
echo ""
echo "======================================================"

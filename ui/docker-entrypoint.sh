#!/bin/sh

echo "Injecting environment variables..."

# For development mode - inject into /app/index.html
if [ -f /app/index.html ]; then
    echo "Found development index.html"
    # Create a temporary file
    cp /app/index.html /app/index.html.tmp
    
    # Replace placeholders with actual values from environment
    sed -i "s|%VITE_DEVICE_SERVICE%|$VITE_DEVICE_SERVICE|g" /app/index.html.tmp
    sed -i "s|%VITE_DATA_SERVICE%|$VITE_DATA_SERVICE|g" /app/index.html.tmp
    sed -i "s|%VITE_RULE_ENGINE_SERVICE%|$VITE_RULE_ENGINE_SERVICE|g" /app/index.html.tmp
    sed -i "s|%VITE_ANALYTICS_SERVICE%|$VITE_ANALYTICS_SERVICE|g" /app/index.html.tmp
    sed -i "s|%VITE_REPORTING_SERVICE%|$VITE_REPORTING_SERVICE|g" /app/index.html.tmp
    
    # Replace the original file
    mv /app/index.html.tmp /app/index.html
    
    echo "Environment variables injected into /app/index.html"
fi

# For production mode - inject into /app/dist/index.html
if [ -f /app/dist/index.html ]; then
    echo "Found production index.html"
    # Create a temporary file
    cp /app/dist/index.html /app/dist/index.html.tmp
    
    # Replace placeholders with actual values from environment
    sed -i "s|%VITE_DEVICE_SERVICE%|$VITE_DEVICE_SERVICE|g" /app/dist/index.html.tmp
    sed -i "s|%VITE_DATA_SERVICE%|$VITE_DATA_SERVICE|g" /app/dist/index.html.tmp
    sed -i "s|%VITE_RULE_ENGINE_SERVICE%|$VITE_RULE_ENGINE_SERVICE|g" /app/dist/index.html.tmp
    sed -i "s|%VITE_ANALYTICS_SERVICE%|$VITE_ANALYTICS_SERVICE|g" /app/dist/index.html.tmp
    sed -i "s|%VITE_REPORTING_SERVICE%|$VITE_REPORTING_SERVICE|g" /app/dist/index.html.tmp
    
    # Replace the original file
    mv /app/dist/index.html.tmp /app/dist/index.html
    
    echo "Environment variables injected into /app/dist/index.html"
fi

echo "Starting application..."
# Start the application
exec "$@"

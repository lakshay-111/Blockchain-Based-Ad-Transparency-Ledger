#!/bin/bash

PID_FILE=".frontend.pid"

if [ -f "$PID_FILE" ]; then
    echo "⚠️  Frontend seems to be already running. Run ./stop.sh first."
    exit 1
fi

echo "🚀 Starting Web3 Frontend..."
cd frontend || exit 1

# Start the Vite server in the background, redirecting output
npm run dev > ../frontend.log 2>&1 &
PID=$!

# Save the Process ID so we can stop it later
echo $PID > ../$PID_FILE

echo "✅ Frontend is running secretly in the background (PID: $PID)."
echo "🌐 Loading Dashboard at: http://localhost:5173"
echo "📝 Terminal logs are being saved to frontend.log"

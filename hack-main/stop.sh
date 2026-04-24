#!/bin/bash

PID_FILE=".frontend.pid"

if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    echo "🛑 Stopping Web3 Frontend (PID: $PID)..."
    kill $PID 2>/dev/null
    rm "$PID_FILE"
    echo "✅ Frontend successfully stopped."
else
    echo "⚠️  Frontend is not currently running (No .frontend.pid found)."
fi

# Fallback: kill any trailing Vite processes just to be perfectly clean
pkill -f "vite" 2>/dev/null

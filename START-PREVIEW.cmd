@echo off
set NODE_ENV=development
echo Starting AJIX local preview...

cd /d C:\Users\John_Israel\Desktop\ajix\ajix
if exist .next (
  echo Cleaning stale Next build cache...
  rmdir /s /q .next
)

echo Launching Next.js dev server on http://localhost:4028/homepage
start "" http://localhost:4028/homepage
start cmd /k npm run dev

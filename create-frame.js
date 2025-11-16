const canvas = require('canvas');
const fs = require('fs');

// Create a simple frame image
const canvasObj = canvas.createCanvas(500, 500);
const ctx = canvasObj.getContext('2d');

// Fill background with transparent
ctx.clearRect(0, 0, 500, 500);

// Draw a decorative frame border
const borderWidth = 20;
const frameColor = '#FFD700'; // Gold color

// Outer border
ctx.fillStyle = frameColor;
ctx.fillRect(0, 0, 500, 20);          // top
ctx.fillRect(0, 480, 500, 20);        // bottom
ctx.fillRect(0, 0, 20, 500);          // left
ctx.fillRect(480, 0, 20, 500);        // right

// Inner decorative elements
ctx.strokeStyle = frameColor;
ctx.lineWidth = 3;
ctx.strokeRect(25, 25, 450, 450);

// Save image
const buffer = canvasObj.toBuffer('image/png');
fs.writeFileSync('public/img/default-frame.png', buffer);
console.log('Frame image created successfully!');

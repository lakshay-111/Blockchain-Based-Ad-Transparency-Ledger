const fs = require('fs');
const babel = require('@babel/core');
const code = fs.readFileSync('./src/components/GuidedDemo.jsx', 'utf8');

try {
  babel.transformSync(code, {
    presets: ['@babel/preset-react'],
    filename: 'GuidedDemo.jsx'
  });
  console.log("Transpile OK");
} catch (e) {
  console.log("Transpile ERROR:", e);
}

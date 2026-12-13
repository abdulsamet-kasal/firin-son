// HTML ve JS ile oluşturulan kartları birlikte tara.
module.exports = {
  content: ['./public/index.html','./views/*.html','./public/js/*.js'],
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            fire: { 50:'#fef7ee',100:'#fdedd3',200:'#f9d7a5',300:'#f5b96d',400:'#f09333',500:'#ec7a12',600:'#dd6008',700:'#b74709',800:'#92390f',900:'#763110',950:'#401606' },
            dark: { 50:'#f6f6f6',100:'#e7e7e7',200:'#d1d1d1',300:'#b0b0b0',400:'#888888',500:'#6d6d6d',600:'#5d5d5d',700:'#4f4f4f',800:'#454545',900:'#3d3d3d',950:'#1a1a1a' },
            wa: { 500: '#25D366', 600: '#128C7E', 700: '#075E54' }
          },
          fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] }
        }
      }
    };

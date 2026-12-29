// 纸飞机穿过行间。所有位置都从当前镜内进度重建。
const tau = 2 * Math.PI
const xOf = p => W * (1.25 * p - 0.13)
const yOf = p => H * (.5 + .18 * Math.sin(tau * (p - .11)) - .085 * p)
const planeX = xOf(u), planeY = yOf(u)
function line(points, color, width) {
  g.beginPath()
  for (const [x,y] of points) g.lineTo(x, y)
  g.strokeStyle = color
  g.lineWidth = width
  g.stroke()
}
function fold(points, color) {
  g.beginPath()
  for (const [x,y] of points) g.lineTo(x, y)
  g.closePath()
  g.fillStyle = color
  g.fill()
}
for (let k = 0; k < 6; k++) {
  const x = 106 + k * 342
  line([[x,0],[x,H]], '#2d1a121a', 1)
}
// The columns separate just before the plane reaches them.
const chars = Array.from(text)
for (let col = 0; col < 9; col++) {
  const x = 116 + 211 * col
  const offset = (x - planeX) / 335
  const wind = Math.exp(-offset * offset * 1.8)
  const h = yOf((x/W + .13)/1.25)
  for (let j = -2; j < 10; j++) {
    const base = j*146 + (col%2 ? 1 : -1)*(u-.5)*290 + 70*rand(col+1)
    const sign = Math.sign(base-h)
    const y = base + sign * wind * 185 * Math.exp(-Math.abs(base-h)/205)
    const n = (j + 30 + col) % (chars.length + 1)
    if (!chars[n] || y < -90 || y > H+90) continue
    g.save()
    g.translate(x-15*wind, y)
    g.rotate(-.15 * sign * wind)
    g.globalAlpha = col === 4 ? 1 : .22 + .47 * rand(col+12)
    label(chars[n],0,0,col === 4 ? 125 : 92,col === 4 ? red : ink)
    g.restore()
  }
}
const trail = []
for (let i = 0; i <= 110; i++) {
  const p = u - .66 * (1-i/110)
  trail.push([xOf(p), yOf(p)+ 21*Math.sin(33*p + 5*u)*(1-i/110)])
}
line(trail, paper, 10)
line(trail, red, 3)
for (let i=0;i<44;i++) {
  const q = (rand(i)+u*2.8)%1
  const p = u - .42*q
  g.save()
  g.translate(xOf(p)-40,yOf(p)+(rand(i+50)-.5)*450*q)
  g.rotate(q*9+i)
  g.globalAlpha = 1-q
  fold([[-12,0],[10,0],[0,9]],i%4 ? red : ink)
  g.restore()
}
g.save()
g.translate(planeX,planeY)
g.rotate(Math.atan2(yOf(u+.001)-yOf(u-.001),xOf(.002)-xOf(0))+.16)
g.scale(1.15,1.15+.13*Math.cos(17*u))
fold([[-155,-52],[167,-38],[-57,36]],'#ff6752')
fold([[-57,36],[167,-38],[-87,87]],'#87212a')
fold([[-87,87],[-25,46],[167,-38]],'#541822')
fold([[-87,87],[167,-38],[12,105]],red)
line([[-57,36],[167,-38]],paper,2)
g.restore()

import { chromium } from 'playwright-core'
import { resolve,join } from 'node:path'
import { mkdirSync,mkdtempSync,copyFileSync } from 'node:fs'
import { spawn,execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { once } from 'node:events'
mkdirSync('.tmp',{recursive:true})
const cwd=mkdtempSync(resolve('.tmp/export-'))
const cli=resolve(process.argv[2]||'lyriccanvas/cli.mjs')
const proc=spawn(process.execPath,[cli,'open'],{cwd,windowsHide:true})
let browser
try{
 const url=(await once(proc.stdout,'data'))[0].toString().trim()
 browser=await chromium.launch({channel:'chrome',headless:true})
 const page=await browser.newPage({viewport:{width:1600,height:1000}})
 page.on('pageerror',e=>console.error(e.message))
 await page.goto(url)
 await page.waitForSelector('.shot.selected')
 await page.waitForTimeout(900)
 await page.screenshot({path:'docs/workbench.png'})
 await page.selectOption('#target','s2')
 const propose=()=>execFileSync(process.execPath,[cli,'propose','s2','0',resolve('examples/paper-plane.js'),'纸飞机穿过字阵'],{cwd,stdio:'pipe'})
 propose()
 assert.throws(propose,/版本已变化/)
 await page.getByText('纸飞机穿过字阵',{exact:false}).waitFor()
 await page.click('#B')
 await page.waitForTimeout(350)
 await page.screenshot({path:'.tmp/candidate.png'})
 await page.click('#accept')
 await page.waitForSelector('#variants',{state:'hidden'})
 await page.selectOption('#target','s4')
 await page.click('#accept')
 await page.waitForSelector('#variants',{state:'hidden'})
 await page.click('#export');await page.click('#start')
 await page.waitForSelector('#modal a',{timeout:180000})
 const name=await page.locator('#modal a').textContent()
 const path=join(cwd,'.lyriccanvas/exports',name)
 console.log(path)
 mkdirSync('outputs',{recursive:true})
 copyFileSync(path,resolve('outputs/unread-demo-0.2.mp4'))
}finally{await browser?.close();proc.kill()}

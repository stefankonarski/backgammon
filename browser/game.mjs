import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const base = process.env.BACKGAMMON_URL || 'http://127.0.0.1:8096'
const key = 'backgammon.v1'

async function exercise(page, engine) {
  const click = action => page.click(`[data-action="${action}"]`)
  const point = n => page.locator(`#board [data-point="${n}"]`)
  const state = () => page.evaluate(k => JSON.parse(localStorage[k]),key)
  const restore = async game => {
    await page.evaluate(([k,g]) => localStorage.setItem(k,JSON.stringify(g)),[key,game])
    await page.reload()
    await page.waitForSelector('#board .row')
  }
  await page.goto(base)
  await page.waitForSelector('#board .row')
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const original = await state()
  const touch = engine === chromium ? await page.context().newCDPSession(page) : null
  for (const [lang,color] of [['de','white'],['en','black']]) {
    assert.equal(await page.getAttribute('html','lang'),lang)
    for (const [width,height] of [[320,650],[844,390],[390,844]]) {
      await page.setViewportSize({width,height})
      assert.ok(await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect()
        return document.documentElement.scrollWidth <= innerWidth &&
          rect(innerHeight <= 560 ? '.history' : 'h1').right <= rect('nav').left
      }),`overlap in ${lang} at ${width}`)
    }
    // WebKit can still be laying out the board after the orientation changes.
    await page.locator('[data-action="new"]').click({timeout:20000})
    await page.check(`input[value="${color}"]`)
    await page.selectOption('[name=target]','11')
    await click('match')
    const game = await state()
    assert.equal(game.target,11)
    assert.equal(game.color,color)
    game.stage = 'moving'
    game.dice = [6,4]
    game.events = [{action:'opening',dice:game.dice}]
    await restore(game)
    for (const depth of [false,true]) {
      if (depth) await click('perspective')
      if (depth) await page.waitForFunction(()=>document.body.style.getPropertyValue('--table'))
      const start = await point(24).boundingBox()
      const end = await point(14).boundingBox()
      assert.equal(start.x < end.x,color==='black')
      const x = start.x+start.width/2, y = start.y+start.height/2
      const dest = {x:end.x+end.width/2,y:end.y+end.height/2}
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(2,2,{steps:4})
      await page.mouse.up()
      assert.equal((await state()).steps.length,0)
      if (touch) {
        const send = (type,touchPoints) => touch.send('Input.dispatchTouchEvent',{type,touchPoints})
        await send('touchStart',[{x,y}])
        await send('touchMove',[{x:x+10,y}])
        await send('touchMove',[dest])
        await send('touchEnd',[])
      } else {
        await page.mouse.move(x,y)
        await page.mouse.down()
        await page.mouse.move(dest.x,dest.y,{steps:6})
        await page.mouse.up()
      }
      await page.waitForSelector('[data-action=commit]')
      assert.deepEqual((await state()).steps.map(s=>s.to),[18,14])
      await click('preview')
      await click('step')
      await click('stop')
      assert.equal((await state()).steps.length,2)
      await click('undo')
      await page.reload()
      assert.equal((await state()).steps.length,1)
      await click('undo')
      await point(24).tap()
      assert.equal(await page.locator('#board .destination').count(),3)
      await point(14).tap()
      await click('undo')
      await click('undo')
    }
    await click('perspective')
    await click('resign')
    await click('resign-1')
    assert.deepEqual((await state()).dice,[6,4])
    await click('resign')
    await click('resign-3')
    assert.equal((await state()).score[-1],3)
    await Promise.all([page.waitForEvent('load'),page.click('#language')])
    assert.equal((await state()).score[-1],3)
  }
  await restore(original)
  await click('new')
  await page.click('.preferences summary')
  assert.equal(await page.isChecked('[name=forced]'),false)
  await page.check('[name=forced]')
  await page.selectOption('[name=speed]','0.5')
  const forced = {...original,stage:'moving',dice:[6,4],board:Array(26).fill(0)}
  forced.board[25] = 1
  forced.board[19] = -2
  await restore(forced)
  await point(25).tap()
  await point(21).tap()
  assert.deepEqual((await state()).steps.map(s=>s.to),[21,15])
  await click('undo')
  await page.reload()
  assert.equal((await state()).steps.length,1)
  await click('new')
  await page.click('.preferences summary')
  assert.equal(await page.inputValue('[name=speed]'),'0.5')
  await page.uncheck('[name=forced]')
  forced.board.fill(0)
  forced.board[11] = 1
  forced.dice = [2,2]
  await restore(forced)
  await point(11).tap()
  assert.equal(await point(3).getAttribute('data-count'),'4')
  await point(3).tap()
  await click('undo')
  assert.deepEqual((await state()).steps.map(s=>s.to),[9,7,5])
  await restore(original)
  // Replay a complete synthetic match through the archive and interrupt its third batch.
  const length = await page.evaluate(async () => {
    const {newGame,legalTurns,commit,offer,respond,roll}=await import('/game.js')
    const {storeGame}=await import('/library.js')
    const {replay}=await import('/archive.js')
    const game=newGame(5)
    let seed=341
    const random=()=> (seed=seed*16807%2147483647)/2147483647
    for(let n=0;!game.result && n<300;n++){
      if(n>=1&&n<=3){offer(game);respond(game,true)}
      roll(game,()=>Math.floor(random()*6)+1)
      const paths=legalTurns(game)
      game.steps=paths[Math.floor(paths.length*random())]
      commit(game)
    }
    game.finishedAt=Date.now()
    await storeGame(game)
    return replay(game).length
  })
  let batches = 0
  await page.route('**/analysis',route => ++batches === 3 ? route.fulfill({status:503}) : route.continue())
  const analyze = async () => {
    for (const name of ['history','archive','group-0','analyze']) await click(name)
  }
  await analyze()
  await page.waitForSelector('dialog [role=alert]')
  assert.match(await page.innerText('dialog'),/16\/\d+.*\n+Server ausgelastet/)
  await page.reload()
  await analyze()
  await page.waitForSelector('[data-action=filter]',{timeout:60000})
  await click('filter')
  assert.equal(await page.locator('button[data-action^="view-"]').count(),length)
  assert.equal(batches,Math.ceil(length/8)+1)
  await click('detail')
  await click('analyze')
  await page.waitForSelector('[data-action=filter]')
  assert.equal(batches,Math.ceil(length/8)+1)
  // A failed coach check must leave the entire turn available. The recap
  // offers a retry and export even when the engine is unavailable.
  const roll = {...original,trainer:true,stage:'moving',dice:[6,4],events:[{action:'opening',dice:[6,4]}]}
  await restore(roll)
  await page.unroute('**/analysis')
  await page.route('**/analysis',route=>route.fulfill({status:504}))
  await point(24).tap()
  await point(14).tap()
  await click('commit')
  await page.waitForSelector('[data-action=again]')
  assert.match(await page.innerText('#controls'),/Zeitlimit/)
  assert.equal((await state()).steps.length,2)
  await click('again')
  await page.route('**/analysis/config',route=>route.fulfill({status:502}))
  await click('resign')
  await click('resign-3')
  await click('recap')
  await page.waitForSelector('dialog [role=alert]')
  assert.match(await page.innerText('dialog'),/Engine/)
  assert.ok(await page.isVisible('dialog [data-action=export]'))
  console.log(engine.name(), 'OK', length, 'decisions')
}

for (const engine of [chromium,webkit]) {
  const browser = await engine.launch()
  const page = await browser.newPage({locale:'de-DE',hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(7500)
  const errors = []
  page.on('pageerror',err => errors.push(err.message))
  try {
    await exercise(page,engine)
    assert.deepEqual(errors,[])
  } catch (error) {
    await mkdir('browser-results',{recursive:true})
    await page.screenshot({path:'browser-results/'+engine.name()+'.png',fullPage:true})
    console.error(errors,await page.locator('body').innerText())
    throw error
  } finally { await browser.close() }
}

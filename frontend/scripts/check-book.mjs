// Run with the local dev server and a Playwright installation. Image calls are intercepted.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const load = createRequire(import.meta.url);
const {chromium} = load(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.TEST_SITE || "http://localhost:3000";
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  try {
    for (const width of [1280,390]) {
      const page = await browser.newPage({viewport:{width,height:820},reducedMotion:"reduce"});
      const click = name => page.getByRole("button",{name,exact:true}).click();
      const failures = [];
      let count=0, revisions=0, release;
      page.on("pageerror",e=>failures.push(e.message));
      await page.route("**/api/generate", async route=>{
        count++;
        const data=route.request().postDataJSON();
        assert.deepEqual(data,{answers:{narrative:"Changed meaning",styles:"Botanical",placement:"Wrist"},include_mockup:false});
        if (count===1) {await new Promise(r=>{release=r;});await route.fulfill({status:503});}
        else await route.fulfill({json:{generation_id:"test",version:1,flash_image_url:base+"/study-1.jpg",design_summary:{story:"A new beginning."}}});
      });
      await page.route("**/api/revise",async route=>{
        revisions++;assert.equal(route.request().postDataJSON().revision_note,"More open space");
        await route.fulfill({json:{generation_id:"test",version:2,flash_image_url:base+"/study-2.jpg"}});
      });
      await page.goto(base);
      await page.locator('main[aria-busy="false"]').waitFor();
      const starts = page.getByRole("button", {name:"Let's start", exact:true});
      assert.equal(await starts.count(), 2);
      const museum = page.getByRole("region", {name:/Discover plenty/});
      const photos = museum.getByRole("button", {name:/^View /});
      assert.equal(await photos.count(), 7);
      const dialog = page.getByRole("dialog");
      for (const [i, photo] of (await photos.all()).entries()) {
        await photo.click();
        await dialog.waitFor();
        const name = await photo.getAttribute("aria-label");
        assert.equal(await dialog.getByRole("heading").textContent(), name.slice(5));
        const image = dialog.getByRole("img");
        await image.evaluate(img=>img.decode());
        assert.equal(await image.getAttribute("alt"),await photo.locator("img").getAttribute("alt"));
        if (i===0) await page.keyboard.press("Escape");
        else if (i===1) await page.mouse.click(4,4);
        else await click("Close");
        await dialog.waitFor({state:"hidden"});
        assert.ok(await photo.evaluate(el=>el===document.activeElement));
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.getByRole("link",{name:"Meet Us"}).click();
      await page.locator("#meet-us img").evaluate(img=>img.decode());
      assert.ok(await page.locator("#meet-us").evaluate(el=>el.getBoundingClientRect().top<innerHeight));
      assert.equal(await page.locator("[data-journal]").getAttribute("data-open"), "false");
      await click("Shopping bag");
      await dialog.getByText("Your bag is empty.").waitFor();
      await click("Close");
      await starts.last().click();
      assert.ok(Math.abs((await page.locator("#make-unique").boundingBox()).y) <= 1);
      await click("Open sketchbook");
      await click("Back");
      assert.ok(await museum.evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<=1));
      await starts.first().click();
      await click("Open sketchbook");
      await click("A fresh start");await click("Next page");
      await click("Botanical");await click("Next page");await click("Wrist");await click("Review my answers");
      await click("Edit Style");await click("Abstract");await click("Cancel");
      await click("Edit Meaning");await page.getByRole("textbox").fill("Changed meaning");await click("Save changes");
      assert.equal(count,0);await page.reload();await click("Confirm & generate");
      await page.getByRole("progressbar").waitFor();
      while(!release) await new Promise(r=>setTimeout(r,10));
      release();await page.getByRole("alert").waitFor();await click("Confirm & generate");
      await page.getByLabel(/Complete edition/).check();
      await click("MUSEEN home");
      await click("Make Unique");await click("Open sketchbook");
      await page.getByText("Changed meaning",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Edit |Confirm & generate/}).count(),0);
      await click("View my design");
      await click("MUSEEN home");await click("Shopping bag");
      await dialog.getByText("Complete edition · A$3.90",{exact:true}).waitFor();
      await click("Demo checkout");await page.reload();
      await page.getByText("Complete edition · A$3.90",{exact:true}).waitFor();
      await click("Simulate payment success");await page.getByText("Photo try-on",{exact:true}).waitFor();
      await page.getByRole("textbox").fill("More open space");await click("Create version 2");await click("Version 1");
      assert.equal(revisions,1);assert.equal(count,2);
      assert.equal(await page.getByRole("button",{name:"Create version 2"}).count(),0);
      await click("MUSEEN home");await click("My sketchbook");
      await dialog.getByText("Your design · Version 1").waitFor();
      await click("Open my design");await page.getByText("Photo try-on",{exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(failures,[]);await page.close();console.log(width+"px: cover, gallery, navigation, review, edits, progress, retry, checkout, restore and versions passed");
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

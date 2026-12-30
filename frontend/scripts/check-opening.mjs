// Run against the local dev server. This never submits the questionnaire.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
// One second of PCM silence exercises the real browser decoder without a media dependency.
const sample = Buffer.alloc(44 + 16000);
sample.write("RIFF");
sample.writeUInt32LE(sample.length - 8, 4);
sample.write("WAVEfmt ", 8);
sample.writeUInt32LE(16, 16);
sample.writeUInt16LE(1, 20);
sample.writeUInt16LE(1, 22);
sample.writeUInt32LE(8000, 24);
sample.writeUInt32LE(16000, 28);
sample.writeUInt16LE(2, 32);
sample.writeUInt16LE(16, 34);
sample.write("data", 36);
sample.writeUInt32LE(16000, 40);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      hasTouch: mobile,
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    if (mobile) {
      // Some mobile browsers require a direct tap after opening.
      await page.addInitScript(() => {
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          HTMLMediaElement.prototype.play = play;
          return Promise.reject(new DOMException("Autoplay disabled", "NotAllowedError"));
        };
      });
    }
    await page.goto(process.env.TEST_SITE || "http://127.0.0.1:3000");
    const button = name => page.getByRole("button", { name, exact: true });
    await page.locator('main[aria-busy="false"]').waitFor();
    await button("Let's start").first().click();
    const open = button("Open sketchbook");
    await open.waitFor();
    const music = page.locator("audio");
    if (!await music.getAttribute("src")) {
      const selection = page.waitForEvent("filechooser");
      await button("Choose music").click();
      await (await selection).setFiles({
        name: "sample.wav", mimeType: "audio/wav", buffer: sample,
      });
    }
    await page.waitForFunction(() => document.querySelector("audio").readyState >= 2);
    const position = () => page.locator("[data-journal]").evaluate(el =>
      Number(el.style.getPropertyValue("--opened")));
    assert.equal(await position(), 0);
    assert.equal(await button("Next page").count(), 0);
    assert.ok(await music.evaluate(el => el.paused));

    const swipe = async (from, to) => {
      const client = await page.context().newCDPSession(page);
      const send = (type, y) => client.send("Input.dispatchTouchEvent", {
        type, touchPoints: y ? [{ x: 180, y }] : [],
      });
      await send("touchStart", from);
      await send("touchMove", to);
      await send("touchEnd");
      await client.detach();
    };
    if (mobile) await swipe(510, 360);
    else await page.mouse.wheel(0, 340);
    await page.waitForFunction(() => {
      const value = Number(document.querySelector("[data-journal]").style.getPropertyValue("--opened"));
      return value > 0.25 && value < 0.8;
    });
    const midway = await position();
    if (mobile) await swipe(360, 465);
    else await page.mouse.wheel(0, -215);
    await page.waitForFunction(previous =>
      Number(document.querySelector("[data-journal]").style.getPropertyValue("--opened")) < previous,
      midway);
    assert.ok(await music.evaluate(el => el.paused));
    if (mobile) await swipe(640, 120);
    else for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 120);
    await button("A fresh start").waitFor();
    assert.equal(await position(), 1);
    if (mobile) {
      assert.ok(await music.evaluate(el => el.paused));
      await button("Play music").click();
    }
    await page.waitForFunction(() => {
      const track = document.querySelector("audio");
      return track.currentTime > 0 && track.volume > 0.1 && track.volume < 0.4;
    });
    await button("A fresh start").click();
    await button("Next page").click();
    await button("Botanical").waitFor();
    await page.mouse.wheel(0, -220);
    assert.equal(await position(), 1);
    assert.ok(await music.evaluate(el => !el.paused && el.loop));
    await button("Pause music").click();
    assert.ok(await music.evaluate(el => el.paused));
    await button("Play music").click();
    await button("Pause music").waitFor();
    const audio = await music.elementHandle();
    await button("MUSEEN home").click();
    await page.waitForFunction(el => el.paused, audio);
    await button("Let's start").first().click();
    await button("Botanical").waitFor();
    assert.equal(await open.count(), 0);
    assert.deepEqual(errors, []);
    console.log(mobile ? "Touch" : "Wheel", "opening, reversal, music, subsequent turn and resume passed");
    await page.close();
  }
} finally {
  await browser.close();
}

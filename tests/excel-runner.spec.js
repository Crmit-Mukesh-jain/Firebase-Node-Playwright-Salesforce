const { test } = require('@playwright/test');
const getTestCasesFromExcel = require('../utils/excelReader');
const { sendResult } = require('../scripts/sendResult');
const { decrypt } = require('../utils/decrypt');
const { maskIfSensitive } = require('../utils/mask_inputvalue');
const fs = require('fs');
const path = require('path');

const STORY_ID = process.env.STORY_ID;
let testCases = [];
const screenshotDir = path.resolve(__dirname, `../screenshots`);
const logsDir = path.resolve(__dirname, '../logs');

fs.mkdirSync(screenshotDir, { recursive: true });
fs.mkdirSync(logsDir, { recursive: true });

const stdoutPath = path.join(logsDir, `stdout_${STORY_ID}.log`);
const stderrPath = path.join(logsDir, `stderr_${STORY_ID}.log`);
const stdoutStream = fs.createWriteStream(stdoutPath, { flags: 'w' });
const stderrStream = fs.createWriteStream(stderrPath, { flags: 'w' });

const results = [];

test.describe.configure({ mode: 'serial' });

test.describe(`📘 Playwright Test for Story ID: ${STORY_ID}`, () => {
  // ✅ Moved declaration here
  let testStartedAt;
  let popup;

  test.beforeAll(async () => {
    testStartedAt = new Date().toISOString();
    testCases = await getTestCasesFromExcel(STORY_ID);
    if (!testCases.length) console.warn('No test cases found.');
  });

  test('🔧 Execute Test Steps from Excel', async ({ page }) => {
    if (testCases.length === 0) test.skip();

    for (let i = 0; i < testCases.length; i++) {
      const {
        action,
        targetType,
        targetLabel,
        InputValue,
        url,
        screenshot,
        screenshot_Name,
        errorPath
      } = testCases[i];

      const result = {
        step: i + 1,
        action: action?.toUpperCase(),
        target: `${targetType}: ${targetLabel}`,
        status: 'Pending',
        error: 'No Error',
        timestamp: new Date().toISOString(),
        screenshot: screenshot?.toLowerCase() === 'yes' ? 'YES' : 'NO',
        screenshot_Name: `${screenshot_Name}`,
        errorScreenshotPath: `${errorPath}` || '',
      };

      let selector = '';
      switch ((targetType || '').toLowerCase()) {
        case 'text':
          selector = `text=${targetLabel}`;
          break;
        case 'role':
          const [role, name] = targetLabel.split(':');
          selector = `role=${role}[name="${name}"]`;
          break;
        case 'menuitem':
          selector = `role=menuitem[name="${targetLabel}"]`;
          break;
        case 'button':
          selector = `role=button[name="${targetLabel}"]`;
          break;
        case 'selector':
          selector = targetLabel;
          break;
        case '':
          break;
        default:
          console.warn(`⚠️ Unknown targetType "${targetType}" at row ${i + 2}`);
      }

      try {
        switch (action.toLowerCase()) {
          case 'navigate':
            stdoutStream.write(`🌐 Navigating to ${url}\n`);
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 40000 });
            break;

          case 'fill':
            let decrypted = InputValue;
            //  let encryptText;
            if (targetLabel.toLowerCase().includes('username') || targetLabel.toLowerCase().includes('password')) {
              decrypted = decrypt(InputValue);
            }
              await page.fill(selector, decrypted);
                // Mask the value in result logs
              testCases[i].InputValue = (targetLabel.toLowerCase().includes('username') || targetLabel.toLowerCase().includes('password'))? '******': InputValue;
            break;
          
          case 'fillMasked':
            let valueToFill = InputValue; // still use real value for actual input
            console.log('valueToFill', valueToFill);
            if (targetLabel.toLowerCase().includes('username') || targetLabel.toLowerCase().includes('password')) {
               valueToFill = decrypt(valueToFill);
               let safeValue = maskIfSensitive(action, targetLabel, InputValue);
              stdoutStream.write(`🔤 Filling ${targetLabel} with value ${safeValue}\n`);
            }
            await page.locator(targetLabel).fillMasked(valueToFill, { timeout: 20000 });
          break;
          
          case 'click':
            stdoutStream.write(`🖱️ Clicking ${selector}\n`);
            if (targetType === 'css:hasText') {
              await page.locator(targetLabel, { hasText: InputValue }).click({ timeout: 20000 });
            }else{
              await page.locator(selector).click({ timeout: 20000 });
            }
            break;

          case 'wait':
            if (selector) {
              await page.waitForSelector(selector, {
                timeout: parseInt(InputValue || '5000'),
              });
            } else {
              await page.waitForTimeout(parseInt(InputValue || '5000'));
            }
            break;
          
             case 'waitForPage':
            stdoutStream.write(`🧭 Waiting for popup/new page to load...\n`);

            popup = await context.waitForEvent('page');
            await popup.waitForLoadState('load');

            const dynamicUrl = popup.url();
            stdoutStream.write(`✅ Popup page opened at: ${dynamicUrl}\n`);
            break;

            case 'screenshot':
              if (targetType === 'page' && InputValue?.toLowerCase() === 'yes') {
                const pageToCapture = popup || page;
                const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                const storyId = row?.Story_ID || 'unknown';

                const screenshotPath = `screenshots/${storyId}-popup-fullpage-${timestamp}.png`;

                stdoutStream.write(`📸 Taking full-page screenshot of: ${pageToCapture.url()}\n`);

                await pageToCapture.screenshot({
                  path: screenshotPath,
                  fullPage: true
                });
              }
              break;

          case 'checktitle':
            const pageTitle = await page.title();
            testCases[i].PageTitle = pageTitle;
            stdoutStream.write(`✅ Page title: ${pageTitle}\n`);
            break;

          default:
            console.warn(`⚠️ Unknown action "${action}" at row ${i + 2}`);
        }

        if (screenshot?.toLowerCase() === 'yes') {
          // const timestamp = new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 15); // e.g., 20250718T080421]
          const filename = `${STORY_ID}_Step_${i + 1}_${screenshot_Name || 'Screenshot'}.png`;
          const screenshotFolder = path.join(screenshotDir, STORY_ID);
          fs.mkdirSync(screenshotFolder, { recursive: true });
          const filePath = path.join(screenshotFolder, filename);
          await page.screenshot({ path: filePath, fullPage: true });
          testCases[i].screenshotFolder = filePath;
          result.screenshotFolder = filePath;
        }

        result.status = 'Success';
      } catch (err) {
        result.status = 'Failed';
        result.error = err.message;
        stderrStream.write(`❌ Error at row ${i + 2}: ${err.message}\n`);
        testCases[i].Error = err.message;
        if (result.status === 'Failed' && !page.isClosed()) {
          try {
            const errorDir = path.join(__dirname, '../screenshots', STORY_ID, 'errors');
            fs.mkdirSync(errorDir, { recursive: true });
            const screenshotFile = `${STORY_ID}_Step_${i + 1}_${result.screenshot_Name || 'Screen'}_Error.png`;
            await page.screenshot({ path: path.join(errorDir, screenshotFile) });
            result.errorScreenshotPath = path.join(errorDir, screenshotFile);
          } catch (err) {
            console.error(`❌ Could not take error screenshot for step ${i}:`, result.error);
          }
        }
      }
        results.push(result);
      }
    });

  test.afterAll(async () => {
    const jsonPath = path.join(logsDir, `results_${STORY_ID}.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2));
    stdoutStream.end();
    stderrStream.end();

    // ✅ Now testStartedAt is accessible here
    await sendResult({
      storyId: STORY_ID,
      testStartedAt: testStartedAt,
      stepResults: results,
      stdoutPath: stdoutPath,
      stderrPath: stderrPath,
      screenshotDir: screenshotDir
    });
  });
});

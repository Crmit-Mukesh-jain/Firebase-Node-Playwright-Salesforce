const express = require('express');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const { sendResult } = require('./sendResult');
const { DateTime } = require('luxon');

const app = express();
app.use(express.json());

app.post('/test-trigger', (req, res) => {
  const { storyId } = req.body;
  if (!storyId) return res.status(400).json({ error: 'Missing storyId' });

  // Step 1: Immediately respond to Agentforce (to avoid timeout)
  res.status(202).json({ status: 'accepted', message: `Test started for ${storyId}` });

  // Step 2: Run test + process result asynchronously
  const command = `npx cross-env STORY_ID=${storyId} npx playwright test`;

  exec(command, async (error, stdout, stderr) => {
    try {
      const testStartedAt = DateTime.utc().toISO();

      // Save stdout and stderr to files
      const logsDir = path.join(__dirname, 'logs');
      if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir);

      const stdoutPath = path.join(logsDir, `${storyId}_stdout.txt`);
      const stderrPath = path.join(logsDir, `${storyId}_stderr.txt`);

      fs.writeFileSync(stdoutPath, stdout || '');
      fs.writeFileSync(stderrPath, stderr || '');

      // Load stepResults from a temp JSON file written by your test
      const resultJsonPath = path.join(__dirname, `results`, `${storyId}_results.json`);
      const stepResults = fs.existsSync(resultJsonPath)
        ? JSON.parse(fs.readFileSync(resultJsonPath, 'utf8'))
        : [];

      // Call sendResult async (upload logs + screenshots)
      await sendResult({
        storyId,
        testStartedAt,
        stepResults,
        stdoutPath,
        stderrPath,
        screenshotDir: path.join(__dirname, 'screenshots'),
      });

      console.log(`[server] ✅ Finished uploading results for ${storyId}`);
    } catch (err) {
      console.error(`[server] ❌ Error processing result for ${storyId}:`, err.message);
    }
  });
});

const axios = require('axios');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const getToken = require('../utils/getToken');
const { DateTime } = require('luxon');
const OBJECT_NAME = 'Test_Result__c';

/**
 * Sends test results and selected screenshots to Salesforce.
 *
 * @param {Object} params
 * @param {string} params.storyId - Story ID like "S101"
 * @param {string} params.testStartedAt - ISO timestamp
 * @param {Array<Object>} params.stepResults - Array of step result JSON
 * @param {string} params.stdoutPath - Path to stdout.txt
 * @param {string} params.stderrPath - Path to stderr.txt
 * @param {string} params.screenshotDir - Path to screenshots folder
 */
async function sendResult({ storyId, testStartedAt, stepResults, stdoutPath, stderrPath, screenshotDir }) {
  if (!storyId || !testStartedAt || !Array.isArray(stepResults)) {
    console.error('❌ Missing required input for sendResult.');
    return;
  }

  // Step 1: Get OAuth token and Salesforce URL
  const { token: ACCESS_TOKEN, instanceUrl: SALESFORCE_URL } = await getToken();

  // Step 2: Create Test_Result__c record
  const resultPayload = {
    Story_ID__c: storyId,
    TestStartedAt__c: testStartedAt,
    Result_JSON__c: JSON.stringify({ storyId, testStartedAt, results: stepResults }),
  };

  let recordId;
  try {
    const result = await axios.post(
      `${SALESFORCE_URL}/services/data/v58.0/sobjects/${OBJECT_NAME}`,
      resultPayload,
      {
        headers: {
          Authorization: `Bearer ${ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000 // 30 seconds max per upload
      }
    );

    recordId = result.data.id;
    console.log(`✅ Created Test_Result__c: ${recordId}`);
  } catch (err) {
    console.error('❌ Error creating Test_Result__c:', err.response?.data || err.message);
    return;
  }

  // Step 3: Upload logs
  await uploadAttachment(recordId, stdoutPath, 'stdout.txt', SALESFORCE_URL, ACCESS_TOKEN);
  await uploadAttachment(recordId, stderrPath, 'stderr.txt', SALESFORCE_URL, ACCESS_TOKEN);

  // Step 4: Upload screenshots for this storyId only
  const storyFolderPath = path.join(screenshotDir, storyId); // e.g., ./screenshots/S101
  const errorFolderPath = path.join(storyFolderPath, 'errors'); // ./screenshots/S101/errors

  if (fs.existsSync(storyFolderPath)) {
    const allFiles = fs.readdirSync(storyFolderPath).filter(f => f.endsWith('.png'));
    const testStartTime = DateTime.fromISO(testStartedAt);
    const uploadedStepIndexes = new Set();
   
    for (const step123 of stepResults) {
      const { step, timestamp, screenshot_Name } = step123;
      if (step === undefined || !timestamp) continue;
    
      
      // const timePart = stepTime.toFormat("yyyyLLdd'T'HHmmss");
      const maxGapSeconds = 30;
       
      // Look for a matching file for this stepIndex
      const matchingFile = allFiles.find(file => {
        const stepTime = DateTime.fromISO(timestamp);
        const expectedPrefix = `${storyId}_Step_${step}_${screenshot_Name}`;
        const matchesStep = file.startsWith(expectedPrefix);
        // if (matchesTime) {
        //   const fileTime = DateTime.fromFormat(matchesTime[0], "yyyyLLdd'T'HHmmss");
        //   const secondsDiff = Math.abs(fileTime.diff(stepTime, 'seconds').seconds);
        //   matchesTime = secondsDiff <= maxGapSeconds;
        // }
        // const matchesStep = file.includes(`${storyId}_Step_${step}_${screenshot_Name}`);
       
        const isWithinWindow = stepTime.diff(testStartTime, 'seconds').seconds >= 0 &&
          stepTime.diff(testStartTime, 'seconds').seconds <= maxGapSeconds;
        return matchesStep && isWithinWindow;
      });
  
      // Upload only one screenshot per stepIndex
      if (matchingFile && !uploadedStepIndexes.has(step)) {
        const fullPath = path.join(storyFolderPath, matchingFile);
        await uploadAttachment(recordId, fullPath, matchingFile, SALESFORCE_URL, ACCESS_TOKEN);
        uploadedStepIndexes.add(step);
      }
    }

    if (uploadedStepIndexes.size === 0) {
      console.warn(`⚠️ No valid screenshots found for storyId ${storyId}.`);
    } else {
      console.log(`📸 Uploaded ${uploadedStepIndexes.size} unique screenshot(s) for storyId ${storyId}.`);
    }

  } else if (fs.existsSync(errorFolderPath)) {
  const errorFiles = fs.readdirSync(errorFolderPath).filter(f => f.endsWith('.png'));
  const testStartTime = DateTime.fromISO(testStartedAt);
  const uploadedStepIndexes = new Set();

  for (const step123 of stepResults) {
    const { step, status, timestamp, screenshot_Name } = step123;

    // Only proceed if the step failed
    if (!step || !timestamp || status === 'Passed') continue;

    const stepTime = DateTime.fromISO(timestamp);
    const expectedPrefix = `${storyId}_Step_${step}_${screenshot_Name}`;
    const maxGapSeconds = 30;

    // Look for matching error screenshot
    const matchingFile = errorFiles.find(file => {
      const matchesStep = file.startsWith(expectedPrefix);
      const isWithinWindow =
        stepTime.diff(testStartTime, 'seconds').seconds >= 0 &&
        stepTime.diff(testStartTime, 'seconds').seconds <= maxGapSeconds;
      return matchesStep && isWithinWindow;
    });

    if (matchingFile && !uploadedStepIndexes.has(step)) {
      const fullPath = path.join(errorFolderPath, matchingFile);
      await uploadAttachment(recordId, fullPath, matchingFile, SALESFORCE_URL, ACCESS_TOKEN);
      uploadedStepIndexes.add(step);
    }
  }

  if (uploadedStepIndexes.size === 0) {
    console.warn(`⚠️ No valid error screenshots found for storyId ${storyId}.`);
  } else {
    console.log(`❌ Uploaded ${uploadedStepIndexes.size} error screenshot(s) for storyId ${storyId}.`);
  }
}   
  else {
    console.warn(`⚠️ Screenshot folder not found for storyId ${storyId}. Expected path: ${storyFolderPath}`);
  }
}

/**
 * Uploads a file to Salesforce as an Attachment related to the parentId.
 *
 * @param {string} parentId - Test_Result__c ID
 * @param {string} filePath - Absolute path to file
 * @param {string} fileName - File name to show in Salesforce
 * @param {string} SALESFORCE_URL
 * @param {string} ACCESS_TOKEN
 */
async function uploadAttachment(parentId, filePath, fileName, SALESFORCE_URL, ACCESS_TOKEN) {
  if (!fs.existsSync(filePath)) {
    console.warn(`⚠️ File not found: ${filePath}`);
    return;
  }

  const fileData = fs.readFileSync(filePath);
  const base64Data = fileData.toString('base64');

  const attachmentPayload = {
    ParentId: parentId,
    Name: fileName,
    Body: base64Data,
  };

  try {
    await axios.post(
      `${SALESFORCE_URL}/services/data/v58.0/sobjects/Attachment`,
      attachmentPayload,
      {
        headers: {
          Authorization: `Bearer ${ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000 // 30 seconds max per upload
      }
    );
    console.log(`📎 Uploaded attachment: ${fileName}`);
  } catch (err) {
    console.error(`❌ Failed to upload ${fileName}:`, err.response?.data || err.message);
  }
}

module.exports = { sendResult };

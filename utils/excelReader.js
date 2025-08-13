const Excel = require('exceljs');
const path = require('path');

module.exports = async function getTestCasesFromExcel(storyId) {
  const workbook = new Excel.Workbook();
  await workbook.xlsx.readFile(path.resolve(__dirname, '../testcases.xlsx'));
  const sheet = workbook.worksheets[0];

  const cases = [];

  for (let i = 2; i <= sheet.rowCount; i++) {
    const row = sheet.getRow(i);
    if (row.getCell(1).value?.toString().trim() === storyId) {
      cases.push({
        url: row.getCell(2).value?.toString().trim(),
        action: row.getCell(3).value?.toLowerCase().trim(),
        targetType: row.getCell(4).value?.toString().trim() || null,
        targetLabel: row.getCell(5).value?.toString().trim() || null,
        InputValue: row.getCell(6).value?.toString().trim() || null,
        screenshot: row.getCell(7).value?.toString().trim() || null,
        screenshot_Name: row.getCell(8).value?.toString().trim() || null,
      });
    }
  }

  return cases;
};

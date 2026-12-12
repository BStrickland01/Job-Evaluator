function logOpportunitiesToSheet(opportunities, emailDate) {
  const cfg = getConfig();
  if (!cfg.summarySheetId) {
    throw new Error('Job Summary Spreadsheet ID is not set in Add-on Settings.');
  }

  const ss = SpreadsheetApp.openById(cfg.summarySheetId);
  const tabName = Utilities.formatDate(new Date(), 'America/New_York', 'M/d');
  let sheet = ss.getSheetByName(tabName);

  const headers = cfg.includeExtendedCols
    ? [
        'Email Time', 'Email Type', 'Recruiting Company Name', 'Recruiter Name',
        'Recruiter Phone#', 'Recruiter Email Address', 'Recruiting Company Website',
        'Job Location', 'Job Type', 'Is Job Fulltime or Contract', 'Job Skills Listed',
        'Job Pay', 'Job Match %', 'Job Skills I\'m missing', 'Job Stage'
      ]
    : [
        'Recruiting Company Name', 'Recruiter Name', 'Recruiter Email Address',
        'Job Location', 'Is Job Fulltime or Contract', 'Job Type', 'Job Pay',
        'Job Skills Listed', 'Job Match %', 'Job Skills I\'m Missing', 'Should I Apply'
      ];

  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  const existingData = sheet.getDataRange().getValues();
  const existingKeys = new Set();
  for (let i = 1; i < existingData.length; i++) {
    existingKeys.add(existingData[i].join('|').toLowerCase().slice(0, 180));
  }

  let added = 0;
  const formattedTime = Utilities.formatDate(
    emailDate ? new Date(emailDate) : new Date(),
    'America/New_York',
    'M/d/yyyy h:mm a'
  ) + ' EST';

  opportunities.forEach(function (opp) {
    const row = cfg.includeExtendedCols
      ? [
          formattedTime,
          opp.emailType,
          opp.recruitingCompanyName,
          opp.recruiterName,
          opp.recruiterPhone,
          opp.recruiterEmailAddress,
          opp.recruitingCompanyWebsite,
          opp.jobLocation,
          opp.jobType,
          opp.isJobFulltimeOrContract,
          opp.jobSkillsListed,
          opp.jobPay,
          opp.jobMatchPercent + '%',
          opp.jobSkillsMissing,
          '1st Outreach (' + opp.shouldIApply + ')'
        ]
      : [
          opp.recruitingCompanyName,
          opp.recruiterName,
          opp.recruiterEmailAddress,
          opp.jobLocation,
          opp.isJobFulltimeOrContract,
          opp.jobType,
          opp.jobPay,
          opp.jobSkillsListed,
          opp.jobMatchPercent + '%',
          opp.jobSkillsMissing,
          opp.shouldIApply
        ];

    const dedupeKey = row.join('|').toLowerCase().slice(0, 180);
    if (!existingKeys.has(dedupeKey)) {
      sheet.appendRow(row);
      existingKeys.add(dedupeKey);
      added++;
    }
  });

  return { tabName: tabName, addedCount: added };
}
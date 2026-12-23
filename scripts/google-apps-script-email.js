/**
 * =========================================================================
 * GOOGLE APPS SCRIPT - Conference Email & Google Drive Manuscript Storage
 * =========================================================================
 * 
 * SETUP INSTRUCTIONS:
 * 1. Open Google Sheets -> Extensions -> Apps Script (or script.google.com)
 * 2. Paste this entire code into `Code.gs` and click Save (💾).
 * 3. IMPORTANT (Authorize Permissions):
 *    - In the toolbar dropdown at the top, select function: `testAuthorizationAndCreateFolder`
 *    - Click 'Run' (▶️)
 *    - A popup "Authorization required" will appear -> Click 'Review Permissions' -> Select your Google Account -> Click 'Advanced' -> Click 'Go to Conference (unsafe)' -> Click 'Allow'.
 *    - This grants Google Drive & Gmail permissions to the script.
 * 4. Deploy as Web App:
 *    - Click 'Deploy' -> 'Manage Deployments'
 *    - Click the Pencil icon (Edit)
 *    - Under 'Version', select 'New version' (CRITICAL: Every code update must be deployed as a New Version!)
 *    - Set 'Execute as': 'Me'
 *    - Set 'Who has access': 'Anyone'
 *    - Click 'Deploy'
 */

const SHARED_SECRET = "conference_secret";
const SENDER_NAME = "ESIT Conference Secretariat";
const FOLDER_NAME = "ESIT_Manuscript_Submissions";

// Target Google Drive Folder ID for ESIT Manuscript Submissions
const TARGET_FOLDER_ID = "1A7BPBWVm812p34MAwF06r5G-g-YRP9Od"; 

/**
 * Run this function once in the Apps Script editor to authorize DriveApp and GmailApp permissions!
 */
function testAuthorizationAndCreateFolder() {
  const userEmail = Session.getActiveUser().getEmail();
  Logger.log("👤 Script executing as Google Account: " + userEmail);

  let folder;
  if (TARGET_FOLDER_ID && TARGET_FOLDER_ID.trim() !== "") {
    try {
      folder = DriveApp.getFolderById(TARGET_FOLDER_ID.trim());
      Logger.log("✅ Successfully connected to Target Folder: '" + folder.getName() + "' (ID: " + folder.getId() + ")");
    } catch (err) {
      Logger.log("⚠️ Could not open TARGET_FOLDER_ID (" + TARGET_FOLDER_ID + "): " + err.message);
      Logger.log("👉 ACTION REQUIRED: Share folder " + TARGET_FOLDER_ID + " with " + userEmail + " with 'Editor' permissions, or create the script in the same Google Account!");
      folder = getOrCreateFolder(FOLDER_NAME);
      Logger.log("📁 Falling back to folder in current account Drive: '" + folder.getName() + "' (ID: " + folder.getId() + ")");
    }
  } else {
    folder = getOrCreateFolder(FOLDER_NAME);
    Logger.log("📁 Using auto-created folder: '" + folder.getName() + "' (ID: " + folder.getId() + ")");
  }
  
  if (userEmail) {
    GmailApp.sendEmail(userEmail, "ESIT Google Drive & Gmail Service Test", "Google Drive & Gmail API permissions have been authorized successfully for ESIT Conference!\n\nFolder Name: " + folder.getName() + "\nFolder ID: " + folder.getId());
    Logger.log("✅ Test confirmation email sent to: " + userEmail);
  }
}

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({
    status: "ok",
    service: "ESIT Conference Google Apps Script Service",
    timestamp: new Date().toISOString()
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "error",
        message: "Empty payload received"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const body = JSON.parse(e.postData.contents);

    // Verify Shared Secret Key
    if (body.secret && body.secret !== SHARED_SECRET) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "error",
        message: "Unauthorized: Invalid Secret Key"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // =========================================================================
    // ACTION 1: Upload Manuscript to Google Drive
    // =========================================================================
    if (body.action === "upload_manuscript" || body.fileData) {
      const { 
        fileData, 
        fileName = "Manuscript.pdf", 
        mimeType = "application/pdf",
        submissionId = "ESIT-" + Date.now(),
        paperTitle = "Untitled Manuscript",
        authorName = "Author",
        authorEmail = "",
        track = "General Track"
      } = body;

      if (!fileData) {
        return ContentService.createTextOutput(JSON.stringify({
          status: "error",
          message: "Missing fileData (base64 string)"
        })).setMimeType(ContentService.MimeType.JSON);
      }

      // Remove base64 data URL prefix if present
      let cleanBase64 = fileData;
      if (cleanBase64.indexOf("base64,") > -1) {
        cleanBase64 = cleanBase64.split("base64,")[1];
      }

      // Find or create Drive Folder
      let folder;
      if (TARGET_FOLDER_ID && TARGET_FOLDER_ID.trim() !== "") {
        try {
          folder = DriveApp.getFolderById(TARGET_FOLDER_ID.trim());
        } catch (fErr) {
          folder = getOrCreateFolder(FOLDER_NAME);
        }
      } else {
        folder = getOrCreateFolder(FOLDER_NAME);
      }

      // Decode and create file in Drive
      const decodedBytes = Utilities.base64Decode(cleanBase64);
      const safeFileName = "[" + submissionId + "] " + fileName.replace(/[/\\?%*:|"<>]/g, "-");
      const blob = Utilities.newBlob(decodedBytes, mimeType, safeFileName);
      const driveFile = folder.createFile(blob);

      // Make file accessible via link for reviewers/admin
      try {
        driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {
        // Sharing permission fallback
      }

      const driveUrl = driveFile.getUrl();
      const fileId = driveFile.getId();

      // Log submission into Google Sheet if script is bound to a spreadsheet
      try {
        const ss = SpreadsheetApp.getActiveSpreadsheet();
        if (ss) {
          let sheet = ss.getSheetByName("Submissions");
          if (!sheet) {
            sheet = ss.insertSheet("Submissions");
            sheet.appendRow(["Timestamp", "Submission ID", "Paper Title", "Track", "Author Name", "Author Email", "Drive URL", "File Name"]);
            sheet.getRange(1, 1, 1, 8).setFontWeight("bold").setBackground("#0f3d3e").setFontColor("#ffffff");
          }
          sheet.appendRow([new Date(), submissionId, paperTitle, track, authorName, authorEmail, driveUrl, safeFileName]);
        }
      } catch (sheetErr) {
        // Not bound to spreadsheet or sheet logging skipped
      }

      // Automatically send confirmation email to author if email is provided
      if (authorEmail && authorEmail.includes("@")) {
        try {
          const emailSubject = `[${submissionId}] Manuscript Submission Confirmation - ESIT Conference`;
          const emailHtml = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
              <div style="background-color: #0f3d3e; color: #ffffff; padding: 18px; border-radius: 6px; text-align: center;">
                <h2 style="margin: 0; color: #ffffff;">ESIT Conference Secretariat</h2>
                <span style="font-size: 13px; color: #fef3c7;">Manuscript Submission Receipt</span>
              </div>
              <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
                <p>Dear <strong>${authorName}</strong>,</p>
                <p>We are pleased to confirm that your manuscript has been successfully received by the <strong>ESIT Conference Scientific Committee</strong>.</p>
                
                <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #0f3d3e; border-radius: 6px; padding: 16px; margin: 20px 0;">
                  <p style="margin: 4px 0;"><strong>Submission ID:</strong> <span style="color: #0f3d3e; font-weight: bold;">${submissionId}</span></p>
                  <p style="margin: 4px 0;"><strong>Paper Title:</strong> ${paperTitle}</p>
                  <p style="margin: 4px 0;"><strong>Track:</strong> ${track}</p>
                  <p style="margin: 4px 0;"><strong>Uploaded File:</strong> ${fileName}</p>
                </div>

                <p>Your paper will undergo double-blind peer review by our technical committee. You can monitor your paper's status on the conference portal.</p>
                
                <p>If you need to make any inquiries regarding this paper, please cite your Submission ID <strong>${submissionId}</strong>.</p>
              </div>
              <hr style="border: none; border-top: 1px solid #e2e8f0;" />
              <p style="font-size: 12px; color: #94a3b8; text-align: center;">King Mongkut's University of Technology North Bangkok & ESIT Secretariat</p>
            </div>
          `;

          GmailApp.sendEmail(authorEmail, emailSubject, "", {
            name: SENDER_NAME,
            htmlBody: emailHtml
          });
        } catch (mailErr) {
          // Email dispatch log
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "ok",
        message: "Manuscript successfully uploaded to Google Drive",
        submissionId: submissionId,
        driveUrl: driveUrl,
        fileId: fileId
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // =========================================================================
    // ACTION 1B: Move Withdrawn Manuscript(s) to Google Drive Trash
    // =========================================================================
    if (body.action === "trash_manuscript") {
      const { submissionId = "", fileId = "", pdfUrl = "", cameraReadyPdfUrl = "" } = body;
      const trashedIds = [];

      const extractDriveId = (urlOrId) => {
        if (!urlOrId) return "";
        const str = String(urlOrId).trim();
        const matchD = str.match(/\/d\/([a-zA-Z0-9_-]+)/);
        if (matchD && matchD[1]) return matchD[1];
        const matchId = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (matchId && matchId[1]) return matchId[1];
        if (/^[a-zA-Z0-9_-]{15,}$/.test(str)) return str;
        return "";
      };

      const candidateIds = [
        extractDriveId(fileId),
        extractDriveId(pdfUrl),
        extractDriveId(cameraReadyPdfUrl)
      ].filter(Boolean);

      for (let i = 0; i < candidateIds.length; i++) {
        const id = candidateIds[i];
        try {
          const f = DriveApp.getFileById(id);
          f.setTrashed(true);
          trashedIds.push(id);
        } catch (trashErr) {
          // File may already be deleted or inaccessible
        }
      }

      // Fallback: if no explicit fileId was resolved, scan target folder for [submissionId] prefix
      if (trashedIds.length === 0 && submissionId) {
        try {
          const folder = (TARGET_FOLDER_ID && TARGET_FOLDER_ID.trim() !== "")
            ? DriveApp.getFolderById(TARGET_FOLDER_ID.trim())
            : getOrCreateFolder(FOLDER_NAME);
          const files = folder.getFiles();
          const prefix = "[" + submissionId + "]";
          const crPrefix = "[" + submissionId + "-CAMERA-READY]";
          while (files.hasNext()) {
            const f = files.next();
            const name = f.getName() || "";
            if (name.indexOf(prefix) === 0 || name.indexOf(crPrefix) === 0) {
              f.setTrashed(true);
              trashedIds.push(f.getId());
            }
          }
        } catch (scanErr) {
          // Folder scan fallback skipped
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "ok",
        message: "Processed Google Drive trash request",
        trashedCount: trashedIds.length,
        trashedIds: trashedIds
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // =========================================================================
    // ACTION 2: General Transactional Email Dispatcher
    // =========================================================================
    const { to, recipientName = "Valued Participant", subject = "ESIT Conference Notice", template, data } = body;

    if (!to || !to.includes("@")) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "error",
        message: "Missing or invalid recipient email ('to')"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    let htmlBody = "";

    if (template === "welcome_author") {
      htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <div style="background-color: #0f3d3e; color: #ffffff; padding: 18px; border-radius: 6px; text-align: center;">
            <h2 style="margin: 0; color: #ffffff;">ESIT International Conference</h2>
          </div>
          <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
            <p>Dear <strong>${recipientName}</strong>,</p>
            <p>Thank you for registering on the <strong>ESIT Conference Portal</strong>.</p>
            <p>Your Author account is now active. You may log in to submit manuscripts, track paper review status, and view the conference program.</p>
            <div style="margin: 20px 0; text-align: center;">
              <a href="${data && data.portalUrl ? data.portalUrl : '#'}" style="background-color: #f59e0b; color: #ffffff; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Go to Conference Portal</a>
            </div>
            <p>If you have any questions, feel free to contact the Secretariat.</p>
          </div>
          <hr style="border: none; border-top: 1px solid #e2e8f0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">ESIT Conference Secretariat, KMUTNB</p>
        </div>
      `;
    } else if (template === "password_reset") {
      htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <div style="background-color: #0f3d3e; color: #ffffff; padding: 18px; border-radius: 6px; text-align: center;">
            <h2 style="margin: 0; color: #ffffff;">ESIT Conference Security</h2>
            <span style="font-size: 13px; color: #fef3c7;">Account Access & Password Reset</span>
          </div>
          <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
            <p>Dear <strong>${recipientName}</strong>,</p>
            <p>We received an official request to reset the password associated with your <strong>ESIT Conference Portal</strong> account.</p>
            <p>To proceed with setting a new password, please use the following one-time verification code:</p>
            
            <div style="margin: 24px 0; text-align: center;">
              <div style="display: inline-block; background-color: #f8fafc; border: 2px dashed #0f3d3e; border-radius: 8px; padding: 14px 28px;">
                <span style="font-size: 12px; color: #64748b; display: block; margin-bottom: 4px; font-weight: bold; letter-spacing: 1px;">VERIFICATION CODE (OTP)</span>
                <span style="font-size: 32px; font-weight: 800; color: #0f3d3e; letter-spacing: 6px; font-family: monospace;">${data && (data.otpCode || data.otp_code) ? (data.otpCode || data.otp_code) : '------'}</span>
              </div>
            </div>

            <p style="font-size: 13px; color: #64748b; text-align: center;">
              ⏳ This verification code will expire in <strong>15 minutes</strong> for your security.
            </p>

            <div style="margin: 20px 0; text-align: center;">
              <a href="${data && data.portalUrl ? data.portalUrl : '#'}" style="background-color: #f59e0b; color: #ffffff; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Open Conference Portal</a>
            </div>

            <p style="font-size: 13px; color: #64748b;">
              <em>If you did not request this password reset, you can safely disregard this email. Your password will remain unchanged.</em>
            </p>
          </div>
          <hr style="border: none; border-top: 1px solid #e2e8f0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">ESIT Conference Secretariat & Security Team</p>
        </div>
      `;
    } else if (template === "reviewer_assigned") {
      htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <div style="background-color: #0f3d3e; color: #ffffff; padding: 18px; border-radius: 6px; text-align: center;">
            <h2 style="margin: 0; color: #ffffff;">ESIT Conference Secretariat</h2>
            <span style="font-size: 13px; color: #fef3c7;">Reviewer Appointment Notice</span>
          </div>
          <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
            <p>Dear <strong>${recipientName}</strong>,</p>
            <p>We are honored to invite and appoint you as a <strong>Technical Reviewer</strong> for the <strong>ESIT International Conference</strong>.</p>
            <p>You can now log in to the <strong>Reviewer Evaluation Portal</strong> using your registered email account to view assigned manuscripts, score submissions, and submit peer-review recommendations.</p>
            <div style="margin: 20px 0; text-align: center;">
              <a href="${data && data.portalUrl ? data.portalUrl : '#'}" style="background-color: #0f3d3e; color: #ffffff; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Access Reviewer Portal</a>
            </div>
            <p>Thank you for contributing your expertise to maintaining the academic quality of ESIT.</p>
          </div>
          <hr style="border: none; border-top: 1px solid #e2e8f0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">ESIT Scientific Committee & KMUTNB</p>
        </div>
      `;
    } else if (template === "paper_under_review") {
      htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <div style="background-color: #0f3d3e; color: #ffffff; padding: 18px; border-radius: 6px; text-align: center;">
            <h2 style="margin: 0; color: #ffffff;">ESIT Scientific Committee</h2>
            <span style="font-size: 13px; color: #fef3c7;">Manuscript Status Update</span>
          </div>
          <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
            <p>Dear <strong>${recipientName}</strong>,</p>
            <p>Your manuscript has officially progressed to the <strong>Under Review</strong> stage for the <strong>ESIT Conference</strong>.</p>
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #f59e0b; border-radius: 6px; padding: 16px; margin: 20px 0;">
              <p style="margin: 4px 0;"><strong>Submission ID:</strong> <span style="color: #0f3d3e; font-weight: bold;">${data && data.submissionId ? data.submissionId : 'N/A'}</span></p>
              <p style="margin: 4px 0;"><strong>Paper Title:</strong> ${data && data.paperTitle ? data.paperTitle : 'Your submitted paper'}</p>
              <p style="margin: 4px 0;"><strong>Current Status:</strong> <span style="background-color: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 4px; font-weight: bold; font-size: 12px;">Under Double-Blind Peer Review</span></p>
            </div>
            <p>Our Technical Review Committee is currently evaluating your submission. You will receive an official notification once the evaluation is finalized.</p>
          </div>
          <hr style="border: none; border-top: 1px solid #e2e8f0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">ESIT Conference Secretariat & KMUTNB</p>
        </div>
      `;
    } else if (template === "reviewer_paper_assigned") {
      htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <div style="background-color: #0f3d3e; color: #ffffff; padding: 18px; border-radius: 6px; text-align: center;">
            <h2 style="margin: 0; color: #ffffff;">ESIT Reviewer Assignment</h2>
            <span style="font-size: 13px; color: #fef3c7;">New Manuscript for Evaluation</span>
          </div>
          <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
            <p>Dear <strong>${recipientName}</strong>,</p>
            <p>A new manuscript has been assigned to you for technical evaluation for the <strong>ESIT Conference</strong>.</p>
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #0f3d3e; border-radius: 6px; padding: 16px; margin: 20px 0;">
              <p style="margin: 4px 0;"><strong>Submission ID:</strong> <span style="color: #0f3d3e; font-weight: bold;">${data && data.submissionId ? data.submissionId : 'N/A'}</span></p>
              <p style="margin: 4px 0;"><strong>Paper Title:</strong> ${data && data.paperTitle ? data.paperTitle : 'Assigned Paper'}</p>
              <p style="margin: 4px 0;"><strong>Track:</strong> ${data && data.track ? data.track : 'General Track'}</p>
            </div>
            <p>Please log in to the <strong>Reviewer Evaluation Portal</strong> to read the manuscript and submit your scores and recommendations.</p>
            <div style="margin: 20px 0; text-align: center;">
              <a href="${data && data.portalUrl ? data.portalUrl : '#'}" style="background-color: #0f3d3e; color: #ffffff; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Open Reviewer Portal</a>
            </div>
          </div>
          <hr style="border: none; border-top: 1px solid #e2e8f0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">ESIT Scientific Committee</p>
        </div>
      `;
    } else if (template === "coauthor_submission_notification" || template === "manuscript_submitted") {
      htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <div style="background-color: #0f3d3e; color: #ffffff; padding: 18px; border-radius: 6px; text-align: center;">
            <h2 style="margin: 0; color: #ffffff;">ESIT International Conference</h2>
            <span style="font-size: 13px; color: #fef3c7;">Co-Author Manuscript Submission Notification</span>
          </div>
          <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
            <p>Dear <strong>${recipientName}</strong>,</p>
            <p>You have been listed as a <strong>Co-Author</strong> for a newly submitted manuscript for the <strong>ESIT Conference</strong>.</p>
            
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #0f3d3e; border-radius: 6px; padding: 16px; margin: 20px 0;">
              <p style="margin: 4px 0;"><strong>Submission Tracking ID:</strong> <span style="color: #0f3d3e; font-weight: bold;">${data && data.submissionId ? data.submissionId : 'N/A'}</span></p>
              <p style="margin: 4px 0;"><strong>Paper Title:</strong> ${data && data.paperTitle ? data.paperTitle : 'Submitted Paper'}</p>
              <p style="margin: 4px 0;"><strong>Conference Track:</strong> ${data && data.track ? data.track : 'General Track'}</p>
              <p style="margin: 4px 0;"><strong>Primary Submitter:</strong> ${data && data.primaryAuthor ? data.primaryAuthor : 'Corresponding Author'}</p>
            </div>

            <p>The manuscript has entered the double-blind peer review process. You can monitor conference milestones on the online portal.</p>
            
            <div style="margin: 20px 0; text-align: center;">
              <a href="${data && data.portalUrl ? data.portalUrl : '#'}" style="background-color: #f59e0b; color: #ffffff; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Access Conference Portal</a>
            </div>
          </div>
          <hr style="border: none; border-top: 1px solid #e2e8f0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">ESIT Conference Secretariat, KMUTNB</p>
        </div>
      `;
    } else {
      htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <div style="background-color: #0f3d3e; color: #ffffff; padding: 18px; border-radius: 6px; text-align: center;">
            <h2 style="margin: 0; color: #ffffff;">${subject}</h2>
          </div>
          <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
            <p>Dear <strong>${recipientName}</strong>,</p>
            <p>${data && data.message ? data.message.replace(/\n/g, '<br/>') : "Notification from ESIT Conference"}</p>
          </div>
          <hr style="border: none; border-top: 1px solid #e2e8f0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">ESIT Conference Secretariat</p>
        </div>
      `;
    }

    GmailApp.sendEmail(to, subject, "", {
      name: SENDER_NAME,
      htmlBody: htmlBody
    });

    return ContentService.createTextOutput(JSON.stringify({
      status: "ok",
      message: "Email successfully dispatched via Gmail API"
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Helper to get existing Google Drive folder or create a new one
 */
function getOrCreateFolder(folderName) {
  const folders = DriveApp.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(folderName);
}

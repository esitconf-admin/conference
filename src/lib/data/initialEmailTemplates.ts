import { EmailTemplateConfig } from '../types';

export const defaultEmailTemplates: EmailTemplateConfig[] = [
  {
    id: 'tmpl_welcome',
    name: 'Author Welcome & Registration',
    templateKey: 'welcome_author',
    subject: 'Welcome to ESIT 2025 - Account Registration Confirmation',
    headerTitle: 'ESIT 2025 Conference Registration',
    bodyText: `Dear {name},

Thank you for registering an account on the ESIT 2025 International Conference Portal.

Your Author account is now active. You may log in to submit manuscripts, track paper review status, and view the conference program.

We look forward to your research contributions.`,
    buttonLabel: 'Go to Conference Portal',
    footerNote: 'ESIT 2025 Secretariat, KMUTNB & Amari Pattaya, Thailand.'
  },
  {
    id: 'tmpl_reviewer',
    name: 'Reviewer Role Appointment',
    templateKey: 'reviewer_assigned',
    subject: 'ESIT 2025 - Official Reviewer Role Appointment Notice',
    headerTitle: 'Reviewer Appointment Notice',
    bodyText: `Dear {name},

We are honored to inform you that you have been officially appointed as a Technical Reviewer for the ESIT 2025 International Conference by the Scientific Committee.

You can now log in to access the Reviewer Workspace, review assigned manuscripts, and submit evaluation scores.`,
    buttonLabel: 'Access Reviewer Portal',
    footerNote: 'ESIT 2025 Scientific Peer-Review Committee.'
  },
  {
    id: 'tmpl_submission',
    name: 'Manuscript Received Confirmation',
    templateKey: 'manuscript_submitted',
    subject: 'ESIT 2025 - Manuscript Submission Confirmation',
    headerTitle: 'Manuscript Submission Received',
    bodyText: `Dear {name},

Your manuscript has been successfully received by the ESIT 2025 Conference Secretariat.

Your submission has entered the double-blind peer review process. You will receive notification regarding acceptance or revision according to the milestone schedule.`,
    buttonLabel: 'View Submission Status',
    footerNote: 'ESIT 2025 Technical Program Chairs.'
  },
  {
    id: 'tmpl_reset_pwd',
    name: 'Password Reset & Account Recovery',
    templateKey: 'password_reset',
    subject: 'ESIT Conference - Password Reset Verification Code',
    headerTitle: 'Account Security & Password Reset',
    bodyText: `Dear {name},

We received a request to reset the password for your ESIT Conference account.

Your 6-digit one-time verification code is: {otp_code}

This code is valid for 15 minutes. Please enter it in the password reset dialog on the conference portal to set your new password.

If you did not request a password reset, please ignore this email or notify the Secretariat.`,
    buttonLabel: 'Reset Password on Portal',
    footerNote: 'ESIT Conference Security & Secretariat.'
  },
  {
    id: 'tmpl_decision_accepted',
    name: 'Decision: Paper Accepted',
    templateKey: 'custom_message',
    subject: '[{paper_id}] Acceptance Notification - ESIT Conference',
    headerTitle: 'Manuscript Acceptance Notification',
    bodyText: `Congratulations! Your manuscript has been ACCEPTED for presentation and publication at the ESIT International Conference.

Paper ID: {paper_id}
Paper Title: {paper_title}
Track: {track}
Decision: {status}

Reviewer Feedback:
{reviewer_comments}

Next Steps:
Please prepare and upload your Camera-Ready PDF through the "My Submissions" portal before the Camera-Ready deadline.`,
    buttonLabel: 'Upload Camera-Ready PDF',
    footerNote: 'ESIT Technical Program Committee.'
  },
  {
    id: 'tmpl_decision_revision',
    name: 'Decision: Revision Required',
    templateKey: 'custom_message',
    subject: '[{paper_id}] Revision Required - ESIT Conference',
    headerTitle: 'Manuscript Revision Notice',
    bodyText: `Thank you for submitting your manuscript to the ESIT International Conference. Following peer review, the Technical Committee requires revisions before a final decision can be made.

Paper ID: {paper_id}
Paper Title: {paper_title}
Track: {track}
Decision: {status}

Reviewer Feedback:
{reviewer_comments}

Please address all reviewer comments carefully and submit your revised manuscript.`,
    buttonLabel: 'View Submission Status',
    footerNote: 'ESIT Technical Program Committee.'
  },
  {
    id: 'tmpl_decision_rejected',
    name: 'Decision: Paper Not Accepted',
    templateKey: 'custom_message',
    subject: '[{paper_id}] Review Decision Notification - ESIT Conference',
    headerTitle: 'Manuscript Review Decision',
    bodyText: `Thank you for submitting your manuscript to the ESIT International Conference. After careful double-blind peer review, we regret to inform you that your submission was not accepted for the conference program.

Paper ID: {paper_id}
Paper Title: {paper_title}
Track: {track}
Decision: {status}

Reviewer Feedback:
{reviewer_comments}

We appreciate your interest in ESIT and encourage you to consider future editions.`,
    buttonLabel: 'Visit Conference Portal',
    footerNote: 'ESIT Technical Program Committee.'
  },
  {
    id: 'tmpl_custom',
    name: 'Individual / Custom Message to Delegate',
    templateKey: 'custom_message',
    subject: 'Notice from ESIT 2025 Conference Secretariat',
    headerTitle: 'Official Secretariat Communication',
    bodyText: `Dear {name},

Please be informed of the following update regarding your participation in the ESIT 2025 International Conference:

{custom_message}

If you have any questions, please reply directly to this email.`,
    buttonLabel: 'Visit Conference Portal',
    footerNote: 'ESIT 2025 Conference Organizing Committee.'
  }
];

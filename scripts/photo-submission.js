'use strict';
const form = document.getElementById('submission-form');
if (form) form.addEventListener('submit', event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const value = id => document.getElementById(id).value.trim();
  const body = ['Hello WNY 3RD ALARM,','I would like to submit an existing photo for editorial review.','Preferred public credit: '+value('credit'),'General caption: '+value('caption'),'Source / rights note: '+(value('source') || 'To be discussed'),'I confirm I have permission to submit this image and have reviewed privacy requirements. Publication is subject to separate editorial and rights approval.','Thank you.'].join('\n\n');
  document.getElementById('submission-status').textContent = 'Email draft prepared in your mail app. Nothing has been uploaded or sent by the website.';
  if (typeof gtag === 'function') gtag('event','photo_submission_inquiry_click',{page_location:location.origin+location.pathname});
  location.href='mailto:wny3rdalarm716@gmail.com?subject='+encodeURIComponent('Community photo submission inquiry')+'&body='+encodeURIComponent(body);
});

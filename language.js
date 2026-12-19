(() => {
  const UI = () => window.__HINDI_UI || {};
  const EXTRA = {
    setupKicker: 'शुरू करने से पहले',
    coverageKicker: 'मूल्यांकन कवरेज',
    topicsCount: '10 विषय',
    heroEyebrow: 'ग्राहकों की सुरक्षा करें। प्रक्रिया का पालन करें। समय रहते रिपोर्ट करें।',
    messageA: 'संदेश A',
    messageB: 'संदेश B',
    trainingExample: 'प्रशिक्षण उदाहरण',
    evidenceDetails: 'संदेश या परिस्थिति का विवरण',
    decision: 'निर्णय',
    fontIncrease: 'फ़ॉन्ट आकार बढ़ाएँ',
    fontDecrease: 'फ़ॉन्ट आकार घटाएँ',
    fontReset: 'फ़ॉन्ट आकार सामान्य करें',
    footReady: 'आपके उत्तर और अंक इस स्क्रीन पर नहीं दिखाए जाएँगे।',
    footNoCode: 'मूल्यांकन लोड करने के लिए व्यवस्थापक द्वारा दिया गया सुरक्षित लिंक खोलें।',
    footnoteText: 'गोपनीयता: इस स्क्रीन पर उत्तर और अंक नहीं दिखाए जाते।',
    sidePTimer: 'समय समाप्त होने पर मूल्यांकन अपने आप जमा हो जाएगा। समय सीमा: {minutes} मिनट।',
    customFieldRequired: '{label} का उत्तर देना आवश्यक है।',
    assessmentAck: 'मैं पुष्टि करता/करती हूँ कि ये विवरण सही हैं और मैं स्वयं यह मूल्यांकन दे रहा/रही हूँ।',
    dataUseLink: 'डेटा उपयोग की सूचना पढ़ें',
    dataUseTitle: 'डेटा उपयोग की सूचना',
    dataUseBody: 'आपका नाम, कार्य ईमेल, माँगे गए अतिरिक्त विवरण और मूल्यांकन के उत्तर प्रशासन और रिपोर्टिंग के लिए एकत्र किए जाते हैं। अधिकृत व्यवस्थापक इन्हें देख सकते हैं।',
    phoneHelper: 'देश का कोड चुनें, फिर नंबर दर्ज करें।',
    evidenceFields: { title: 'शीर्षक', from: 'प्रेषक', link: 'लिंक', request: 'अनुरोध', tone: 'लहजा', 'reply-to': 'जवाब का पता' }
  };
  let language = 'en';
  const text = (key, english) => {
    if (language !== 'hi') return english;
    const translated = UI()[key] || EXTRA[key];
    if (translated) return translated;
    console.warn('Missing hi:', key);
    return english;
  };

  function localizeQuestion(question) {
    if (language !== 'hi') return question;
    const isDefaultPool = window.bankshieldGetQuizPoolId?.() === 'default';
    const hi = isDefaultPool ? ((window.__HINDI_MAP || {})[question.id] || {}) : {};
    const q = { ...question };
    const source = { ...hi, ...question };
    if (source.topic_hi) q.topic = source.topic_hi;
    if (source.formatLabel_hi) q.formatLabel = source.formatLabel_hi;
    if (source.prompt_hi) q.prompt = source.prompt_hi;
    if (Array.isArray(source.options_hi) && source.options_hi.length === q.options?.length) q.options = source.options_hi;
    if (Array.isArray(source.left_hi)) q.left = source.left_hi;
    if (Array.isArray(source.right_hi)) q.right = source.right_hi;
    if (source.evidence_hi && q.evidence) q.evidence = source.evidence_hi;
    const nodesHi = source.nodes_hi || hi.nodes_hi;
    if (Array.isArray(nodesHi) && q.nodes) {
      q.nodes = q.nodes.map(node => {
        const translated = nodesHi.find(item => item.id === node.id) || {};
        if (!translated) return node;
        return {
          ...node,
          prompt: translated.prompt_hi || node.prompt_hi || node.prompt,
          options: node.options.map((option, index) => ({
            ...option,
            text: translated.options_hi?.[index]?.text_hi || translated.options_hi?.[index] || option.text_hi || option.text
          }))
        };
      });
    }
    return q;
  }

  function setLanguage(next) {
    language = next === 'hi' ? 'hi' : 'en';
    document.documentElement.lang = language;
    try { localStorage.setItem('bankshield_lang', language); } catch (_) {}
    const isHindi = language === 'hi';
    const button = document.getElementById('lang-toggle');
    if (button) {
      button.querySelector("span").textContent = isHindi ? 'English' : 'हिंदी';
      button.lang = isHindi ? 'en' : 'hi';
      button.setAttribute('aria-label', isHindi ? 'Switch to English' : 'हिंदी में बदलें');
      button.title = isHindi ? 'Switch to English' : 'हिंदी में बदलें';
    }
    const fontButtons = [
      [document.getElementById('font-decrease'), 'fontDecrease', 'Decrease font size'],
      [document.getElementById('font-increase'), 'fontIncrease', 'Increase font size'],
      [document.getElementById('font-reset'), 'fontReset', 'Reset font size']
    ];
    fontButtons.forEach(([el, key, english]) => {
      if (el) { el.title = text(key, english); el.setAttribute('aria-label', text(key, english)); }
    });

    const set = (selector, key, english) => {
      const el = document.querySelector(selector);
      if (el) el.textContent = text(key, english);
    };
    set('.brand small', 'brandTagline', 'Staff security awareness');
    set('.hero h1', 'pageIntroTitle', 'Security awareness for front-line banking staff.');
    set('.hero p', 'pageIntroDesc', 'This assessment focuses on everyday decisions made by clerks and customer-facing branch staff: checking identity, protecting customer information, spotting suspicious messages, following compliance steps, and reporting concerns without disturbing evidence.');
    set('#setup-view .panel .kicker', 'setupKicker', 'Before you begin');
    set('#setup-view .panel h2', 'setupTitle', 'Enter your details');
    const setupDesc = document.querySelector('#setup-view .panel .muted');
    if (setupDesc) setupDesc.textContent = text('setupDesc', 'All fields are required. Use your work details so the training administrator can identify your submission.');
    const labels = document.querySelectorAll('#profile-form label');
    const labelKeys = { 'full-name': 'lblFullName', department: 'lblDept', branch: 'lblBranch', email: 'lblEmail' };
    labels.forEach(el => {
      if (!el.dataset.english) el.dataset.english = el.textContent;
      const key = labelKeys[el.htmlFor];
      if (key) el.textContent = text(key, el.dataset.english);
    });
    const placeholders = [['#full-name','phFullName'],['#department','phDept'],['#branch','phBranch'],['#email','phEmail']];
    placeholders.forEach(([selector,key]) => { const el=document.querySelector(selector); if(el){if(!el.dataset.english)el.dataset.english=el.placeholder;el.placeholder=isHindi?(UI()[key]||el.dataset.english):el.dataset.english;} });
    const foot = document.querySelector('#profile-form .formfoot .micro');
    if (foot) foot.textContent = window.bankshieldHasTestCode?.() ? text('footReady', 'Your answers and score will not be shown on this screen.') : text('footNoCode', 'Open the secure assessment link provided by your administrator to load the assessment.');
    const ackText = document.getElementById('assessment-ack-text');
    const dataUseLink = document.getElementById('data-use-link');
    const dataUseTitle = document.getElementById('data-use-title');
    const dataUseBody = document.getElementById('data-use-body');
    if (ackText) ackText.textContent = text('assessmentAck', 'I confirm these details are accurate and that I am completing this assessment myself.');
    if (dataUseLink) dataUseLink.textContent = text('dataUseLink', 'Read the data-use notice');
    if (dataUseTitle) dataUseTitle.textContent = text('dataUseTitle', 'Data-use notice');
    if (dataUseBody) dataUseBody.textContent = text('dataUseBody', 'Your name, work email, any requested details, and assessment responses are collected for assessment administration and reporting. Authorized administrators can review them.');
    const start = document.querySelector('#profile-form button[type="submit"]');
    if (start) start.querySelector('span').textContent = text('startBtn', 'Start assessment →');
    set('#setup-view aside .sidecard .kicker', 'coverageTitle', 'Question categories');
    const notice = document.querySelector('#setup-view aside .notice');
    if (notice && !notice.dataset.english) notice.dataset.english = notice.innerHTML;
    if (notice) notice.innerHTML = isHindi ? (UI().noticeBox || notice.dataset.english) : notice.dataset.english;
    const footer = document.querySelector('#setup-view .footnote');
    if (footer) footer.textContent = text('footnoteText', 'Privacy: answers and scores are not shown on this screen.');

    const quizKicker = document.querySelector('#quiz-view .quizhead .kicker');
    if (quizKicker) quizKicker.textContent = text('quizKicker', 'Assessment in progress');
    const quizTitle = document.querySelector('#quiz-view .quizhead h2');
    if (quizTitle) quizTitle.textContent = text('quizTitle', 'Security awareness check');
    const navNote = document.querySelector('#nav-note');
    if (navNote) navNote.textContent = text('navNote', 'Your answer is saved when you select “Continue”. You cannot return to previous questions.');
    const sideTitles = document.querySelectorAll('#quiz-view .sidepad h3');
    sideTitles.forEach(el=>{if(!el.dataset.english)el.dataset.english=el.textContent;});
    ['sideHProgress','sideHTimer','sideHPolicy'].forEach((key,i)=>{ if(sideTitles[i])sideTitles[i].textContent=text(key,sideTitles[i].dataset.english||sideTitles[i].textContent); });
    const sideTexts = document.querySelectorAll('#quiz-view .sidepad p');
    sideTexts.forEach(el=>{if(!el.dataset.english)el.dataset.english=el.textContent;});
    ['sidePProgress','sidePTimer','sidePPolicy'].forEach((key,i)=>{ if(sideTexts[i])sideTexts[i].textContent=text(key,sideTexts[i].dataset.english||sideTexts[i].textContent); });
    const timeLimitMinutes=window.bankshieldGetQuizSettings?.()?.timeLimitMinutes||15;
    if(sideTexts[1])sideTexts[1].textContent=sideTexts[1].textContent.replace('{minutes}',String(timeLimitMinutes)).replace('15 minutes',`${timeLimitMinutes} minutes`);
    const finish = document.querySelector('#finish-view');
    if (finish) {
      const kicker=finish.querySelector('.kicker'), title=finish.querySelector('h1'), panel=finish.querySelector('.endpanel');
      if(kicker)kicker.textContent=text('finishKicker','Submission recorded');
      if(title)title.textContent=text('finishTitle','Thank you.');
      if(panel)panel.textContent=text('endPanel','You may close this page now. Please do not refresh or reopen the assessment to try to change your answers.');
      const message=finish.querySelector('#finish-message');
      if(message){
        const timedOut=message.dataset.outcome==='timeout';
        const failed=message.dataset.outcome==='error';
        const english=timedOut?'Time is up. Your saved answers have been submitted. Your score and correct answers will not be displayed here.':failed?'Your assessment ended, but this browser could not save the submission. Please contact the administrator before closing this page.':'Your assessment has been recorded. Your score and correct answers will not be displayed here.';
        message.textContent=timedOut?text('finishMsgTimeout',english):failed?text('finishMsgError',english):text('finishMsgSuccess',english);
      }
    }
    if (typeof drawTimer === 'function' && document.querySelector('#quiz-view:not(.hidden)')) drawTimer();
    if (typeof renderTopics === 'function') renderTopics();
    window.bankshieldRefreshCandidateFields?.();
    if (typeof state !== 'undefined' && state.questions.length && !document.getElementById('quiz-view').classList.contains('hidden')) renderQuestion();
  }

  window.bankshieldLanguage = () => language;
  window.localizeQuestion = localizeQuestion;
  window.bankshieldText = text;
  window.bankshieldEvidenceLabel = key => language === 'hi' ? (EXTRA.evidenceFields[key] || key) : key;
  window.bankshieldSetLanguage = setLanguage;
  window.bankshieldRefreshLanguage = () => setLanguage(language);
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('lang-toggle');
    if (button) button.addEventListener('click', () => setLanguage(language === 'en' ? 'hi' : 'en'));
    const scaleKey = 'bankshield_font_scale';
    let fontScale = 1;
    try { fontScale = Number(localStorage.getItem(scaleKey)) || 1; } catch (_) {}
    const setFontScale = value => {
      fontScale = Math.max(0.8, Math.min(1.5, Math.round(value * 10) / 10));
      document.documentElement.style.setProperty('--font-scale', String(fontScale));
      try { localStorage.setItem(scaleKey, String(fontScale)); } catch (_) {}
      const smaller = document.getElementById('font-decrease');
      const larger = document.getElementById('font-increase');
      if (smaller) smaller.disabled = fontScale <= 0.8;
      if (larger) larger.disabled = fontScale >= 1.5;
    };
    document.getElementById('font-decrease')?.addEventListener('click', () => setFontScale(fontScale - 0.1));
    document.getElementById('font-increase')?.addEventListener('click', () => setFontScale(fontScale + 0.1));
    document.getElementById('font-reset')?.addEventListener('click', () => setFontScale(1));
    setFontScale(fontScale);
    let saved = 'en';
    try { saved = localStorage.getItem('bankshield_lang') || 'en'; } catch (_) {}
    setLanguage(saved);
  });
})();

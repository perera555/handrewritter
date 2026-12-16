"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { LangCode } from "@/lib/shared/layout";

// [English, Sinhala, Tamil]
const D: Record<string, [string, string, string]> = {
  "app.name": ["AI Smart Document Reader", "AI ස්මාර්ට් ලේඛන කියවනය", "AI ஸ்மார்ட் ஆவண வாசிப்பான்"],
  "app.tagline": [
    "Read, correct, rewrite and export Sinhala, Tamil and English documents",
    "සිංහල, දෙමළ සහ ඉංග්‍රීසි ලේඛන කියවන්න, නිවැරදි කරන්න, නැවත ලියන්න සහ අපනයනය කරන්න",
    "சிங்களம், தமிழ், ஆங்கில ஆவணங்களைப் படிக்க, திருத்த, மீண்டும் எழுத, ஏற்றுமதி செய்ய",
  ],
  "nav.section": ["Document workspace", "ලේඛන වැඩබිම", "ஆவணப் பணியிடம்"],
  "nav.reader": ["Document Reader", "ලේඛන කියවනය", "ஆவண வாசிப்பான்"],
  "nav.rewriter": ["AI Rewriter", "AI නැවත ලිවීම", "AI மறுஎழுத்து"],
  "nav.editor": ["Document Editor", "ලේඛන සංස්කාරකය", "ஆவணத் திருத்தி"],
  "nav.designer": ["PDF Designer", "PDF සැලසුම්කරු", "PDF வடிவமைப்பாளர்"],
  "nav.converter": ["Document Converter", "ලේඛන පරිවර්තකය", "ஆவண மாற்றி"],
  "nav.images": ["Image Converter", "රූප පරිවර්තකය", "பட மாற்றி"],
  "nav.print": ["Print Centre", "මුද්‍රණ මධ්‍යස්ථානය", "அச்சு மையம்"],
  "nav.downloads": ["Download Centre", "බාගැනීම් මධ්‍යස්ථානය", "பதிவிறக்க மையம்"],
  "nav.versions": ["Version History", "සංස්කරණ ඉතිහාසය", "பதிப்பு வரலாறு"],

  "common.signOut": ["Sign out", "ඉවත් වන්න", "வெளியேறு"],
  "common.language": ["Language", "භාෂාව", "மொழி"],
  "common.document": ["Document", "ලේඛනය", "ஆவணம்"],
  "common.selectDocument": ["Select a document…", "ලේඛනයක් තෝරන්න…", "ஆவணத்தைத் தேர்ந்தெடுக்கவும்…"],
  "common.noDocument": [
    "Choose a document above, or upload one in the Document Reader.",
    "ඉහතින් ලේඛනයක් තෝරන්න, නැතහොත් ලේඛන කියවනයෙන් එකක් උඩුගත කරන්න.",
    "மேலே ஒரு ஆவணத்தைத் தேர்ந்தெடுக்கவும், அல்லது ஆவண வாசிப்பானில் பதிவேற்றவும்.",
  ],
  "common.noText": [
    "This document has no text yet. Extract it in the Document Reader first.",
    "මෙම ලේඛනයේ තවම පෙළක් නැත. පළමුව ලේඛන කියවනයෙන් පෙළ උපුටා ගන්න.",
    "இந்த ஆவணத்தில் இன்னும் உரை இல்லை. முதலில் ஆவண வாசிப்பானில் உரையைப் பிரித்தெடுக்கவும்.",
  ],
  "common.loading": ["Loading…", "පූරණය වෙමින්…", "ஏற்றுகிறது…"],
  "common.save": ["Save", "සුරකින්න", "சேமி"],
  "common.saving": ["Saving…", "සුරකිමින්…", "சேமிக்கிறது…"],
  "common.saved": ["Saved", "සුරකින ලදී", "சேமிக்கப்பட்டது"],
  "common.cancel": ["Cancel", "අවලංගු කරන්න", "ரத்து செய்"],
  "common.rename": ["Rename", "නැවත නම් කරන්න", "மறுபெயரிடு"],
  "common.download": ["Download", "බාගන්න", "பதிவிறக்கு"],
  "common.view": ["View", "බලන්න", "பார்"],
  "common.edit": ["Edit", "සංස්කරණය", "திருத்து"],
  "common.rewrite": ["Rewrite", "නැවත ලියන්න", "மீண்டும் எழுது"],
  "common.print": ["Print", "මුද්‍රණය", "அச்சிடு"],
  "common.convert": ["Convert", "පරිවර්තනය", "மாற்று"],
  "common.share": ["Share", "බෙදාගන්න", "பகிர்"],
  "common.delete": ["Delete", "මකන්න", "நீக்கு"],
  "common.restore": ["Restore", "ප්‍රතිස්ථාපනය", "மீட்டமை"],
  "common.compare": ["Compare", "සසඳන්න", "ஒப்பிடு"],
  "common.close": ["Close", "වසන්න", "மூடு"],
  "common.preview": ["Preview", "පෙරදසුන", "முன்னோட்டம்"],
  "common.pages": ["Pages", "පිටු", "பக்கங்கள்"],
  "common.pageRange": ["Page range", "පිටු පරාසය", "பக்க வரம்பு"],
  "common.pageRangeHint": ["All pages, or e.g. 1-3, 5", "සියලු පිටු, හෝ උදා. 1-3, 5", "எல்லாப் பக்கங்களும், அல்லது எ.கா. 1-3, 5"],
  "common.working": ["Working…", "ක්‍රියාත්මක වෙමින්…", "செயல்படுகிறது…"],
  "common.queued": ["Waiting in queue…", "පෝලිමේ රැඳී සිටිමින්…", "வரிசையில் காத்திருக்கிறது…"],
  "common.done": ["Done", "සම්පූර්ණයි", "முடிந்தது"],
  "common.failed": ["Failed", "අසාර්ථකයි", "தோல்வி"],
  "common.copyLink": ["Copy link", "සබැඳිය පිටපත් කරන්න", "இணைப்பை நகலெடு"],
  "common.linkCopied": ["Link copied", "සබැඳිය පිටපත් විය", "இணைப்பு நகலெடுக்கப்பட்டது"],
  "common.uploading": ["Uploading…", "උඩුගත වෙමින්…", "பதிவேற்றுகிறது…"],
  "common.dropFiles": ["Drop files here or", "ගොනු මෙතැනට දමන්න හෝ", "கோப்புகளை இங்கே இழுக்கவும் அல்லது"],
  "common.browse": ["browse", "තෝරන්න", "உலாவு"],
  "common.current": ["Current", "වත්මන්", "நடப்பு"],
  "common.open": ["Open", "විවෘත කරන්න", "திற"],
  "common.created": ["Created", "සාදන ලදී", "உருவாக்கப்பட்டது"],
  "common.aiMissing": [
    "Running without an AI key: text extraction uses offline OCR (Tesseract). AI correction, rewriting and translation turn on when ANTHROPIC_API_KEY is added.",
    "AI යතුරක් නොමැතිව ක්‍රියාත්මක වේ: පෙළ උපුටා ගැනීම නොබැඳි OCR (Tesseract) භාවිතා කරයි. ANTHROPIC_API_KEY එක් කළ විට AI නිවැරදි කිරීම, නැවත ලිවීම සහ පරිවර්තනය සක්‍රිය වේ.",
    "AI விசை இல்லாமல் இயங்குகிறது: உரைப் பிரித்தெடுப்பு இணைப்பில்லா OCR (Tesseract) ஐப் பயன்படுத்துகிறது. ANTHROPIC_API_KEY சேர்க்கும்போது AI திருத்தம், மறுஎழுத்து, மொழிபெயர்ப்பு இயங்கும்.",
  ],
  "common.sideBySide": ["Show original side by side", "මුල් ලේඛනය පැත්තකින් පෙන්වන්න", "மூல ஆவணத்தை அருகருகே காட்டு"],

  "lang.si": ["Sinhala", "සිංහල", "சிங்களம்"],
  "lang.en": ["English", "ඉංග්‍රීසි", "ஆங்கிலம்"],
  "lang.ta": ["Tamil", "දෙමළ", "தமிழ்"],
  "lang.auto": ["Detect automatically", "ස්වයංක්‍රීයව හඳුනාගන්න", "தானாகக் கண்டறி"],
  "lang.same": ["Same as source (multilingual)", "මූලාශ්‍රයේ භාෂාවෙන්ම (බහුභාෂා)", "மூலத்தின் மொழியிலேயே (பன்மொழி)"],

  "kind.original_upload": ["Original upload", "මුල් උඩුගත කිරීම", "மூல பதிவேற்றம்"],
  "kind.ocr": ["Original extraction", "මුල් උපුටා ගැනීම", "மூல பிரித்தெடுப்பு"],
  "kind.corrected": ["Corrected", "නිවැරදි කළ", "திருத்தப்பட்டது"],
  "kind.rewritten": ["AI rewritten", "AI නැවත ලියූ", "AI மறுஎழுதியது"],
  "kind.translated": ["Translated", "පරිවර්තනය කළ", "மொழிபெயர்க்கப்பட்டது"],
  "kind.edited": ["Edited", "සංස්කරණය කළ", "திருத்தியது"],
  "kind.formatted": ["Final formatted", "අවසන් හැඩතල ගැන්වූ", "இறுதி வடிவமைப்பு"],
  "kind.restored": ["Restored", "ප්‍රතිස්ථාපිත", "மீட்டமைக்கப்பட்டது"],
  "kind.export": ["Exported file", "අපනයනය කළ ගොනුව", "ஏற்றுமதி கோப்பு"],

  "auth.signIn": ["Sign in", "පිවිසෙන්න", "உள்நுழை"],
  "auth.register": ["Create account", "ගිණුමක් සාදන්න", "கணக்கை உருவாக்கு"],
  "auth.email": ["Email", "විද්‍යුත් තැපෑල", "மின்னஞ்சல்"],
  "auth.password": ["Password", "මුරපදය", "கடவுச்சொல்"],
  "auth.name": ["Name", "නම", "பெயர்"],
  "auth.noAccount": ["No account yet?", "තවම ගිණුමක් නැද්ද?", "இன்னும் கணக்கு இல்லையா?"],
  "auth.haveAccount": ["Already have an account?", "දැනටමත් ගිණුමක් තිබේද?", "ஏற்கனவே கணக்கு உள்ளதா?"],
  "auth.passwordHint": ["At least 8 characters", "අවම වශයෙන් අකුරු 8ක්", "குறைந்தது 8 எழுத்துகள்"],

  "err.INVALID_LOGIN": ["Wrong email or password.", "විද්‍යුත් තැපෑල හෝ මුරපදය වැරදියි.", "மின்னஞ்சல் அல்லது கடவுச்சொல் தவறு."],
  "err.EMAIL_TAKEN": ["An account with this email already exists.", "මෙම විද්‍යුත් තැපෑලෙන් ගිණුමක් දැනටමත් ඇත.", "இந்த மின்னஞ்சலுடன் ஏற்கனவே கணக்கு உள்ளது."],
  "err.AI_NOT_CONFIGURED": [
    "AI is not configured: set ANTHROPIC_API_KEY on the server.",
    "AI සකසා නැත: සේවාදායකයේ ANTHROPIC_API_KEY සකසන්න.",
    "AI அமைக்கப்படவில்லை: சேவையகத்தில் ANTHROPIC_API_KEY ஐ அமைக்கவும்.",
  ],
  "err.AI_REFUSED": ["The AI declined to process this text.", "AI මෙම පෙළ සැකසීම ප්‍රතික්ෂේප කළේය.", "AI இந்த உரையைச் செயலாக்க மறுத்தது."],
  "err.AI_OUTPUT_TOO_LONG": ["The result was too long. Try a smaller selection.", "ප්‍රතිඵලය දිග වැඩියි. කුඩා කොටසක් උත්සාහ කරන්න.", "முடிவு மிக நீளமானது. சிறிய பகுதியை முயற்சிக்கவும்."],
  "err.AI_RATE_LIMITED": ["The AI service is busy. Try again in a minute.", "AI සේවාව කාර්යබහුලයි. මිනිත්තුවකින් නැවත උත්සාහ කරන්න.", "AI சேவை பரபரப்பாக உள்ளது. ஒரு நிமிடத்தில் மீண்டும் முயலவும்."],
  "err.UNSUPPORTED_FILE_TYPE": ["This file type is not supported.", "මෙම ගොනු වර්ගයට සහාය නොදක්වයි.", "இந்தக் கோப்பு வகை ஆதரிக்கப்படவில்லை."],
  "err.FILE_TOO_LARGE": ["The file is larger than 100 MB.", "ගොනුව 100 MB ට වඩා විශාලයි.", "கோப்பு 100 MB ஐ விடப் பெரியது."],
  "err.NO_TEXT_YET": ["Extract the document's text first.", "පළමුව ලේඛනයේ පෙළ උපුටා ගන්න.", "முதலில் ஆவணத்தின் உரையைப் பிரித்தெடுக்கவும்."],
  "err.COULD_NOT_READ_FILE": ["The file could not be read. It may be damaged or password-protected.", "ගොනුව කියවිය නොහැකි විය. එය හානි වී හෝ මුරපදයකින් ආරක්ෂා කර තිබිය හැක.", "கோப்பைப் படிக்க முடியவில்லை. அது சேதமடைந்திருக்கலாம் அல்லது கடவுச்சொல்லால் பாதுகாக்கப்பட்டிருக்கலாம்."],
  "err.INVALID_PAGE_RANGE": ["Invalid page range.", "වලංගු නොවන පිටු පරාසයකි.", "தவறான பக்க வரம்பு."],
  "err.EMPTY_PAGE_RANGE": ["No pages are in that range.", "එම පරාසයේ පිටු නැත.", "அந்த வரம்பில் பக்கங்கள் இல்லை."],
  "err.generic": ["Something went wrong", "යමක් වැරදී ගියේය", "ஏதோ தவறு நடந்தது"],

  "reader.upload": ["Upload a document", "ලේඛනයක් උඩුගත කරන්න", "ஆவணத்தைப் பதிவேற்று"],
  "reader.formats": [
    "PDF, PNG, JPG, JPEG, WEBP, TIFF, DOCX or TXT · up to 100 MB · handwritten or printed",
    "PDF, PNG, JPG, JPEG, WEBP, TIFF, DOCX හෝ TXT · 100 MB දක්වා · අත්අකුරු හෝ මුද්‍රිත",
    "PDF, PNG, JPG, JPEG, WEBP, TIFF, DOCX அல்லது TXT · 100 MB வரை · கையெழுத்து அல்லது அச்சு",
  ],
  "reader.docLang": ["Document language", "ලේඛනයේ භාෂාව", "ஆவணத்தின் மொழி"],
  "reader.myDocuments": ["My documents", "මගේ ලේඛන", "எனது ஆவணங்கள்"],
  "reader.empty": ["No documents yet.", "තවම ලේඛන නැත.", "இன்னும் ஆவணங்கள் இல்லை."],
  "reader.extract": ["Extract text with AI OCR", "AI OCR මගින් පෙළ උපුටා ගන්න", "AI OCR மூலம் உரையைப் பிரித்தெடு"],
  "reader.reExtract": ["Extract again with AI OCR", "AI OCR මගින් නැවත උපුටා ගන්න", "AI OCR மூலம் மீண்டும் பிரித்தெடு"],
  "reader.extracting": ["Reading the document…", "ලේඛනය කියවමින්…", "ஆவணத்தைப் படிக்கிறது…"],
  "reader.extracted": ["Extracted text", "උපුටා ගත් පෙළ", "பிரித்தெடுத்த உரை"],
  "reader.originalDoc": ["Original document", "මුල් ලේඛනය", "மூல ஆவணம்"],
  "reader.needsOcr": [
    "This file is an image or scanned page. Extract its text with AI OCR.",
    "මෙම ගොනුව රූපයක් හෝ ස්කෑන් කළ පිටුවකි. AI OCR මගින් එහි පෙළ උපුටා ගන්න.",
    "இந்தக் கோப்பு ஒரு படம் அல்லது ஸ்கேன் செய்யப்பட்ட பக்கம். AI OCR மூலம் அதன் உரையைப் பிரித்தெடுக்கவும்.",
  ],
  "reader.noPreview": ["No preview available for this file type.", "මෙම ගොනු වර්ගයට පෙරදසුනක් නැත.", "இந்தக் கோப்பு வகைக்கு முன்னோட்டம் இல்லை."],
  "reader.nextSteps": ["Next steps", "ඊළඟ පියවර", "அடுத்த படிகள்"],
  "reader.deleteConfirm": [
    "Delete this document with all its versions and exported files?",
    "මෙම ලේඛනය එහි සියලු සංස්කරණ සහ අපනයන ගොනු සමඟ මකන්නද?",
    "இந்த ஆவணத்தை அதன் அனைத்துப் பதிப்புகள் மற்றும் ஏற்றுமதி கோப்புகளுடன் நீக்கவா?",
  ],

  "rw.subtitle": [
    "Correct, rewrite or translate. The original extraction, corrected and rewritten texts are kept as separate versions.",
    "නිවැරදි කරන්න, නැවත ලියන්න හෝ පරිවර්තනය කරන්න. මුල් උපුටා ගැනීම, නිවැරදි කළ සහ නැවත ලියූ පෙළ වෙන වෙනම සංස්කරණ ලෙස තබා ගැනේ.",
    "திருத்தவும், மீண்டும் எழுதவும் அல்லது மொழிபெயர்க்கவும். மூல, திருத்தப்பட்ட மற்றும் மறுஎழுதிய உரைகள் தனித்தனி பதிப்புகளாக வைக்கப்படும்.",
  ],
  "rw.source": ["Work from", "භාවිතා කරන පදනම", "அடிப்படைப் பதிப்பு"],
  "rw.operation": ["Action", "ක්‍රියාව", "செயல்"],
  "rw.correct": ["Correct spelling, grammar and OCR errors", "අක්ෂර වින්‍යාසය, ව්‍යාකරණ සහ OCR දෝෂ නිවැරදි කරන්න", "எழுத்துப்பிழை, இலக்கணம், OCR பிழைகளைத் திருத்து"],
  "rw.rewrite": ["Rewrite", "නැවත ලියන්න", "மீண்டும் எழுது"],
  "rw.translate": ["Translate", "පරිවර්තනය කරන්න", "மொழிபெயர்"],
  "rw.style": ["Style", "රීතිය", "நடை"],
  "rw.task": ["Type of writing", "ලිවීමේ වර්ගය", "எழுத்து வகை"],
  "rw.output": ["Output language", "ප්‍රතිදාන භාෂාව", "வெளியீட்டு மொழி"],
  "rw.run": ["Run", "ක්‍රියාත්මක කරන්න", "இயக்கு"],
  "rw.none": ["Not created yet", "තවම සාදා නැත", "இன்னும் உருவாக்கப்படவில்லை"],
  "rw.showChanges": ["Highlight changes", "වෙනස්කම් ඉස්මතු කරන්න", "மாற்றங்களைத் தனிப்படுத்து"],
  "rw.factNote": [
    "The AI is instructed to keep every name, date and amount exactly, and never to add information. Numbers that do not appear in the source are flagged below.",
    "සෑම නමක්, දිනයක් සහ මුදලක්ම නොවෙනස්ව තබා ගැනීමටත්, කිසිදු නව තොරතුරක් එක් නොකිරීමටත් AI වෙත උපදෙස් දී ඇත. මූලාශ්‍රයේ නොමැති අංක පහතින් දක්වනු ලැබේ.",
    "ஒவ்வொரு பெயர், தேதி, தொகையையும் மாற்றாமல் வைத்திருக்கவும், புதிய தகவலைச் சேர்க்காமலும் இருக்க AI க்கு அறிவுறுத்தப்பட்டுள்ளது. மூலத்தில் இல்லாத எண்கள் கீழே குறிக்கப்படும்.",
  ],
  "rw.flagged": [
    "Check these numbers — they are not in the source text:",
    "මෙම අංක පරීක්ෂා කරන්න — ඒවා මූලාශ්‍ර පෙළෙහි නොමැත:",
    "இந்த எண்களைச் சரிபார்க்கவும் — அவை மூல உரையில் இல்லை:",
  ],
  "rw.openEditor": ["Open in editor", "සංස්කාරකයේ විවෘත කරන්න", "திருத்தியில் திற"],
  "rw.compareTitle": ["Compare versions", "සංස්කරණ සසඳන්න", "பதிப்புகளை ஒப்பிடு"],

  "style.preserve": ["Keep original meaning", "මුල් අර්ථය රකින්න", "மூல அர்த்தத்தைப் பேணு"],
  "style.professional": ["Professional", "වෘත්තීය", "தொழில்முறை"],
  "style.formal": ["Formal", "විධිමත්", "முறைசார்"],
  "style.academic": ["Academic", "ශාස්ත්‍රීය", "கல்விசார்"],
  "style.business": ["Business", "ව්‍යාපාරික", "வணிக"],
  "style.simple": ["Simple and easy", "සරල සහ පහසු", "எளிமையானது"],
  "style.concise": ["Short and concise", "කෙටි සහ සංක්ෂිප්ත", "சுருக்கமானது"],
  "style.detailed": ["Detailed", "සවිස්තරාත්මක", "விரிவானது"],
  "style.friendly": ["Friendly", "මිත්‍රශීලී", "நட்பானது"],
  "style.official": ["Official document", "නිල ලේඛන", "அதிகாரப்பூர்வ ஆவணம்"],

  "task.improve_sentences": ["Improve sentences", "වාක්‍ය වැඩිදියුණු කිරීම", "வாக்கியங்களை மேம்படுத்து"],
  "task.rewrite_paragraphs": ["Rewrite paragraphs", "ඡේද නැවත ලිවීම", "பத்திகளை மீண்டும் எழுது"],
  "task.professional_writing": ["Professional writing", "වෘත්තීය ලේඛනය", "தொழில்முறை எழுத்து"],
  "task.formal_letter": ["Formal letter", "විධිමත් ලිපිය", "முறையான கடிதம்"],
  "task.academic_writing": ["Academic writing", "ශාස්ත්‍රීය ලේඛනය", "கல்விசார் எழுத்து"],
  "task.business_writing": ["Business writing", "ව්‍යාපාරික ලේඛනය", "வணிக எழுத்து"],
  "task.simple_language": ["Simple language", "සරල භාෂාව", "எளிய மொழி"],
  "task.detailed_explanation": ["Detailed explanation", "සවිස්තර පැහැදිලි කිරීම", "விரிவான விளக்கம்"],
  "task.summarise": ["Summary", "සාරාංශය", "சுருக்கம்"],

  "ed.font": ["Font", "අකුරු වර්ගය", "எழுத்துரு"],
  "ed.size": ["Size", "ප්‍රමාණය", "அளவு"],
  "ed.color": ["Text colour", "පෙළ වර්ණය", "உரை நிறம்"],
  "ed.highlight": ["Highlight", "ඉස්මතු කිරීම", "தனிப்படுத்தல்"],
  "ed.paragraph": ["Paragraph", "ඡේදය", "பத்தி"],
  "ed.h1": ["Heading 1", "ශීර්ෂය 1", "தலைப்பு 1"],
  "ed.h2": ["Heading 2", "ශීර්ෂය 2", "தலைப்பு 2"],
  "ed.h3": ["Heading 3", "ශීර්ෂය 3", "தலைப்பு 3"],
  "ed.bold": ["Bold", "තද", "தடிமன்"],
  "ed.italic": ["Italic", "ඇල", "சாய்வு"],
  "ed.underline": ["Underline", "යටි ඉර", "அடிக்கோடு"],
  "ed.strike": ["Strikethrough", "කපා හැරීම", "அடித்தல்"],
  "ed.alignLeft": ["Align left", "වමට", "இடது"],
  "ed.alignCenter": ["Centre", "මැදට", "மையம்"],
  "ed.alignRight": ["Align right", "දකුණට", "வலது"],
  "ed.justify": ["Justify", "දෙපසට", "இருபுறம்"],
  "ed.lineSpacing": ["Line spacing", "පේළි පරතරය", "வரி இடைவெளி"],
  "ed.paraSpacing": ["Space after paragraph", "ඡේදයට පසු ඉඩ", "பத்திக்குப் பின் இடைவெளி"],
  "ed.bulletList": ["Bulleted list", "බුලට් ලැයිස්තුව", "புள்ளிப் பட்டியல்"],
  "ed.orderedList": ["Numbered list", "අංකිත ලැයිස්තුව", "எண் பட்டியல்"],
  "ed.table": ["Insert table", "වගුවක් ඇතුළු කරන්න", "அட்டவணையைச் செருகு"],
  "ed.addRow": ["Add row", "පේළියක් එක් කරන්න", "வரிசை சேர்"],
  "ed.addCol": ["Add column", "තීරුවක් එක් කරන්න", "நெடுவரிசை சேர்"],
  "ed.delRow": ["Delete row", "පේළිය මකන්න", "வரிசையை நீக்கு"],
  "ed.delCol": ["Delete column", "තීරුව මකන්න", "நெடுவரிசையை நீக்கு"],
  "ed.delTable": ["Delete table", "වගුව මකන්න", "அட்டவணையை நீக்கு"],
  "ed.image": ["Insert image", "රූපයක් ඇතුළු කරන්න", "படத்தைச் செருகு"],
  "ed.pageBreak": ["Page break", "පිටු බිඳුම", "பக்க முறிவு"],
  "ed.undo": ["Undo", "පසුගමනය", "செயல்தவிர்"],
  "ed.redo": ["Redo", "නැවත කරන්න", "மீண்டும் செய்"],
  "ed.aiOnSelection": ["AI on selected text", "තෝරාගත් පෙළට AI", "தேர்ந்த உரைக்கு AI"],
  "ed.correctSel": ["Correct selection", "තේරීම නිවැරදි කරන්න", "தேர்வைத் திருத்து"],
  "ed.rewriteSel": ["Rewrite selection", "තේරීම නැවත ලියන්න", "தேர்வை மீண்டும் எழுது"],
  "ed.translateSel": ["Translate selection", "තේරීම පරිවර්තනය කරන්න", "தேர்வை மொழிபெயர்"],
  "ed.wholeDoc": ["Whole document", "සම්පූර්ණ ලේඛනය", "முழு ஆவணம்"],
  "ed.correctAll": ["Correct whole document", "සම්පූර්ණ ලේඛනය නිවැරදි කරන්න", "முழு ஆவணத்தையும் திருத்து"],
  "ed.rewriteAll": ["Rewrite whole document", "සම්පූර්ණ ලේඛනය නැවත ලියන්න", "முழு ஆவணத்தையும் மீண்டும் எழுது"],
  "ed.selectFirst": ["Select some text first.", "පළමුව පෙළක් තෝරන්න.", "முதலில் சில உரையைத் தேர்ந்தெடுக்கவும்."],
  "ed.unsaved": ["Unsaved changes", "නොසුරැකි වෙනස්කම්", "சேமிக்காத மாற்றங்கள்"],
  "ed.saveAsFinal": ["Save as final formatted", "අවසන් හැඩතල ලෙස සුරකින්න", "இறுதி வடிவமைப்பாகச் சேமி"],
  "ed.pageSetup": ["Page setup", "පිටු සැකසුම", "பக்க அமைப்பு"],
  "ed.unsavedWarn": [
    "Unsaved editor changes will be lost. Continue?",
    "නොසුරැකි වෙනස්කම් නැති වේ. ඉදිරියට යන්නද?",
    "சேமிக்காத மாற்றங்கள் இழக்கப்படும். தொடரவா?",
  ],
  "ed.aiDocNote": [
    "Whole-document AI runs in the background and saves a new version. Save your edits first.",
    "සම්පූර්ණ ලේඛනය සඳහා AI පසුබිමේ ක්‍රියාත්මක වී නව සංස්කරණයක් සුරකියි. පළමුව ඔබේ වෙනස්කම් සුරකින්න.",
    "முழு ஆவண AI பின்னணியில் இயங்கி புதிய பதிப்பைச் சேமிக்கும். முதலில் உங்கள் திருத்தங்களைச் சேமிக்கவும்.",
  ],

  "ds.paper": ["Paper size", "කඩදාසි ප්‍රමාණය", "தாள் அளவு"],
  "ds.orientation": ["Orientation", "දිශානතිය", "திசை"],
  "ds.portrait": ["Portrait", "සිරස්", "நிலைப்படம்"],
  "ds.landscape": ["Landscape", "තිරස්", "கிடைப்படம்"],
  "ds.margins": ["Margins (mm)", "මායිම් (mm)", "ஓரங்கள் (mm)"],
  "ds.top": ["Top", "ඉහළ", "மேல்"],
  "ds.right": ["Right", "දකුණ", "வலது"],
  "ds.bottom": ["Bottom", "පහළ", "கீழ்"],
  "ds.left": ["Left", "වම", "இடது"],
  "ds.fontSize": ["Font size (pt)", "අකුරු ප්‍රමාණය (pt)", "எழுத்துரு அளவு (pt)"],
  "ds.align": ["Text alignment", "පෙළ පෙළගැස්ම", "உரை சீரமைப்பு"],
  "ds.docTitle": ["Document title", "ලේඛන මාතෘකාව", "ஆவணத் தலைப்பு"],
  "ds.showTitle": ["Print title on first page", "පළමු පිටුවේ මාතෘකාව මුද්‍රණය කරන්න", "முதல் பக்கத்தில் தலைப்பை அச்சிடு"],
  "ds.logo": ["Logo", "ලාංඡනය", "சின்னம்"],
  "ds.uploadLogo": ["Upload logo", "ලාංඡනය උඩුගත කරන්න", "சின்னத்தைப் பதிவேற்று"],
  "ds.removeLogo": ["Remove", "ඉවත් කරන්න", "அகற்று"],
  "ds.header": ["Header text", "ශීර්ෂ පෙළ", "தலைப்புப் பகுதி உரை"],
  "ds.footer": ["Footer text", "පාදක පෙළ", "அடிக்குறிப்பு உரை"],
  "ds.pageNumbers": ["Page numbers", "පිටු අංක", "பக்க எண்கள்"],
  "ds.pnPosition": ["Position", "ස්ථානය", "இடம்"],
  "ds.pnFormat": ["Format", "ආකෘතිය", "வடிவம்"],
  "ds.saveLayout": ["Save design", "සැලසුම සුරකින්න", "வடிவமைப்பைச் சேமி"],
  "ds.refresh": ["Update preview", "පෙරදසුන යාවත්කාලීන කරන්න", "முன்னோட்டத்தைப் புதுப்பி"],
  "ds.pageCount": ["{n} pages", "පිටු {n}", "{n} பக்கங்கள்"],
  "ds.layoutTitle": ["Page design", "පිටු සැලසුම", "பக்க வடிவமைப்பு"],
  "ds.typography": ["Text", "පෙළ", "உரை"],
  "ds.titleLogo": ["Title and logo", "මාතෘකාව සහ ලාංඡනය", "தலைப்பும் சின்னமும்"],
  "ds.headerFooter": ["Header, footer and page numbers", "ශීර්ෂය, පාදකය සහ පිටු අංක", "தலைப்பு, அடிக்குறிப்பு, பக்க எண்கள்"],
  "ds.contentNote": [
    "Tables, images and page breaks are added in the Document Editor.",
    "වගු, රූප සහ පිටු බිඳුම් ලේඛන සංස්කාරකයෙන් එක් කෙරේ.",
    "அட்டவணைகள், படங்கள், பக்க முறிவுகள் ஆவணத் திருத்தியில் சேர்க்கப்படும்.",
  ],

  "cv.subtitle": [
    "Convert between PDF, images, DOCX and TXT. Large jobs run in the background.",
    "PDF, රූප, DOCX සහ TXT අතර පරිවර්තනය කරන්න. විශාල කාර්යයන් පසුබිමේ ක්‍රියාත්මක වේ.",
    "PDF, படங்கள், DOCX, TXT இடையே மாற்றவும். பெரிய பணிகள் பின்னணியில் இயங்கும்.",
  ],
  "cv.imSubtitle": [
    "PDF pages to PNG/JPG at 150–600 DPI, images to PDF, and image format conversion.",
    "PDF පිටු 150–600 DPI හි PNG/JPG බවට, රූප PDF බවට, සහ රූප ආකෘති පරිවර්තනය.",
    "PDF பக்கங்களை 150–600 DPI இல் PNG/JPG ஆக, படங்களை PDF ஆக, பட வடிவ மாற்றம்.",
  ],
  "cv.inputs": ["Files to convert", "පරිවර්තනය කළ යුතු ගොනු", "மாற்ற வேண்டிய கோப்புகள்"],
  "cv.target": ["Convert to", "පරිවර්තනය කරන ආකෘතිය", "மாற்ற வேண்டிய வடிவம்"],
  "cv.options": ["Options", "විකල්ප", "விருப்பங்கள்"],
  "cv.dpi": ["Resolution", "විභේදනය", "தெளிவுத்திறன்"],
  "cv.quality": ["JPG quality", "JPG ගුණත්වය", "JPG தரம்"],
  "cv.background": ["Page background", "පිටු පසුබිම", "பக்கப் பின்னணி"],
  "cv.transparent": ["Transparent (PNG)", "විනිවිද පෙනෙන (PNG)", "ஒளிபுகும் (PNG)"],
  "cv.white": ["White", "සුදු", "வெள்ளை"],
  "cv.custom": ["Colour", "වර්ණය", "நிறம்"],
  "cv.combine": ["Combine all into one PDF", "සියල්ල එක PDF එකකට ඒකාබද්ධ කරන්න", "அனைத்தையும் ஒரே PDF ஆக இணை"],
  "cv.split": ["Save each page as its own PDF", "සෑම පිටුවක්ම වෙනම PDF ලෙස සුරකින්න", "ஒவ்வொரு பக்கத்தையும் தனி PDF ஆகச் சேமி"],
  "cv.pageSize": ["PDF page size for images", "රූප සඳහා PDF පිටු ප්‍රමාණය", "படங்களுக்கான PDF பக்க அளவு"],
  "cv.fitImage": ["Same as image", "රූපයට සමාන", "படத்தின் அளவே"],
  "cv.ocrMode": ["Text from PDFs and images", "PDF සහ රූපවලින් පෙළ", "PDF மற்றும் படங்களிலிருந்து உரை"],
  "cv.ocr_auto": ["Use the PDF text layer when reliable, AI OCR otherwise", "විශ්වාසදායක නම් PDF පෙළ ස්තරය, නැතිනම් AI OCR", "நம்பகமானதாக இருந்தால் PDF உரை அடுக்கு, இல்லையெனில் AI OCR"],
  "cv.ocr_always": ["Always use AI OCR", "සැමවිටම AI OCR භාවිතා කරන්න", "எப்போதும் AI OCR"],
  "cv.ocr_never": ["Text layer only (no AI)", "පෙළ ස්තරය පමණි (AI නැතිව)", "உரை அடுக்கு மட்டும் (AI இல்லை)"],
  "cv.start": ["Start conversion", "පරිවර්තනය අරඹන්න", "மாற்றத்தைத் தொடங்கு"],
  "cv.results": ["Results", "ප්‍රතිඵල", "முடிவுகள்"],
  "cv.downloadZip": ["Download all (ZIP)", "සියල්ල බාගන්න (ZIP)", "அனைத்தையும் பதிவிறக்கு (ZIP)"],
  "cv.remove": ["Remove", "ඉවත් කරන්න", "அகற்று"],
  "cv.recent": ["Recent conversions", "මෑත පරිවර්තන", "சமீபத்திய மாற்றங்கள்"],
  "cv.marginMm": ["Margin around image (mm)", "රූපය වටා මායිම (mm)", "படத்தைச் சுற்றி ஓரம் (mm)"],
  "cv.pagesOnlyPdf": ["Applies to PDF inputs", "PDF ආදාන සඳහා පමණි", "PDF உள்ளீடுகளுக்கு மட்டும்"],
  "cv.dpiNote600": ["600 DPI on large pages uses a lot of memory.", "විශාල පිටුවල 600 DPI බොහෝ මතකයක් භාවිතා කරයි.", "பெரிய பக்கங்களில் 600 DPI அதிக நினைவகத்தைப் பயன்படுத்தும்."],
  "cv.inputCount": ["{n} files", "ගොනු {n}", "{n} கோப்புகள்"],

  "pr.subtitle": [
    "Print the whole document or selected pages, with your own paper, margins and fonts.",
    "ඔබේම කඩදාසි, මායිම් සහ අකුරු සමඟ සම්පූර්ණ ලේඛනය හෝ තෝරාගත් පිටු මුද්‍රණය කරන්න.",
    "உங்கள் தாள், ஓரங்கள், எழுத்துருக்களுடன் முழு ஆவணத்தையோ தேர்ந்த பக்கங்களையோ அச்சிடுங்கள்.",
  ],
  "pr.printNow": ["Print", "මුද්‍රණය කරන්න", "அச்சிடு"],
  "pr.preparing": ["Preparing print preview…", "මුද්‍රණ පෙරදසුන සකසමින්…", "அச்சு முன்னோட்டம் தயாராகிறது…"],
  "pr.version": ["Version to print", "මුද්‍රණය කළ යුතු සංස්කරණය", "அச்சிட வேண்டிய பதிப்பு"],

  "dl.subtitle": [
    "Export the current version and download earlier exports. Files are only available to your account.",
    "වත්මන් සංස්කරණය අපනයනය කර පෙර අපනයන බාගන්න. ගොනු ඔබේ ගිණුමට පමණක් ලබා ගත හැක.",
    "நடப்புப் பதிப்பை ஏற்றுமதி செய்து, முந்தைய ஏற்றுமதிகளைப் பதிவிறக்கவும். கோப்புகள் உங்கள் கணக்கிற்கு மட்டுமே கிடைக்கும்.",
  ],
  "dl.exportAs": ["Export as", "අපනයන ආකෘතිය", "ஏற்றுமதி வடிவம்"],
  "dl.export": ["Export and download", "අපනයනය කර බාගන්න", "ஏற்றுமதி செய்து பதிவிறக்கு"],
  "dl.files": ["Exported files", "අපනයනය කළ ගොනු", "ஏற்றுமதி செய்த கோப்புகள்"],
  "dl.noFiles": ["No exported files yet.", "තවම අපනයනය කළ ගොනු නැත.", "இன்னும் ஏற்றுமதி கோப்புகள் இல்லை."],
  "dl.thisDoc": ["This document", "මෙම ලේඛනය", "இந்த ஆவணம்"],
  "dl.allFiles": ["All my files", "මගේ සියලු ගොනු", "எனது எல்லாக் கோப்புகளும்"],
  "dl.shareTitle": ["Share a read-only link", "කියවීමට පමණක් සබැඳියක් බෙදාගන්න", "படிக்க மட்டும் இணைப்பைப் பகிர்"],
  "dl.shareNote": [
    "Anyone with the link can view and download the current version as PDF for 7 days.",
    "සබැඳිය ඇති ඕනෑම කෙනෙකුට දින 7ක් වත්මන් සංස්කරණය බලා PDF ලෙස බාගත හැක.",
    "இணைப்பு உள்ள எவரும் 7 நாட்களுக்கு நடப்புப் பதிப்பைப் பார்த்து PDF ஆகப் பதிவிறக்கலாம்.",
  ],
  "dl.createLink": ["Create link", "සබැඳිය සාදන්න", "இணைப்பை உருவாக்கு"],

  "vh.subtitle": [
    "Every step is kept as its own version. The original upload is never overwritten.",
    "සෑම පියවරක්ම වෙනම සංස්කරණයක් ලෙස තබා ගැනේ. මුල් උඩුගත කිරීම කිසිවිටෙක උඩින් ලියනු නොලැබේ.",
    "ஒவ்வொரு படியும் தனிப் பதிப்பாக வைக்கப்படும். மூல பதிவேற்றம் ஒருபோதும் மேலெழுதப்படாது.",
  ],
  "vh.compareWith": ["Compare with", "සසඳන්න", "இதனுடன் ஒப்பிடு"],
  "vh.restoreConfirm": [
    "Make a copy of this version the current version? Nothing is deleted.",
    "මෙම සංස්කරණයේ පිටපතක් වත්මන් සංස්කරණය කරන්නද? කිසිවක් මකා දැමෙන්නේ නැත.",
    "இந்தப் பதிப்பின் நகலை நடப்புப் பதிப்பாக்கவா? எதுவும் நீக்கப்படாது.",
  ],
  "vh.newName": ["New name", "නව නම", "புதிய பெயர்"],
  "vh.originalFile": ["Original file", "මුල් ගොනුව", "மூலக் கோப்பு"],
  "vh.from": ["from", "සිට", "இலிருந்து"],
  "vh.pick": ["Select a version to view it.", "බැලීමට සංස්කරණයක් තෝරන්න.", "பார்க்க ஒரு பதிப்பைத் தேர்ந்தெடுக்கவும்."],

  "kb.title": ["Sinhala keyboard", "සිංහල යතුරු පුවරුව", "சிங்கள விசைப்பலகை"],
  "kb.singlish": ["Singlish typing (Roman → සිංහල)", "Singlish ටයිප් කිරීම (Roman → සිංහල)", "Singlish தட்டச்சு (Roman → සිංහල)"],
  "kb.singlishHint": [
    "Type Sinhala phonetically with English letters, e.g. aayuboovan → ආයුබෝවන්",
    "ඉංග්‍රීසි අකුරුවලින් ශබ්දානුසාරයෙන් සිංහල ටයිප් කරන්න, උදා. aayuboovan → ආයුබෝවන්",
    "ஆங்கில எழுத்துக்களால் ஒலிப்படி சிங்களம் தட்டச்சு செய்யுங்கள், எ.கா. aayuboovan → ආයුබෝවන්",
  ],
  "kb.keyboard": ["On-screen Sinhala keyboard", "තිරයේ සිංහල යතුරු පුවරුව", "திரை சிங்கள விசைப்பலகை"],
  "kb.singlishHelp": ["Singlish key guide", "Singlish යතුරු මාර්ගෝපදේශය", "Singlish விசை வழிகாட்டி"],
  "reader.typeTitle": ["Type a document", "ලේඛනයක් ටයිප් කරන්න", "ஆவணத்தைத் தட்டச்சு செய்"],
  "reader.typeHint": [
    "Enter the text manually. Use Singlish or the on-screen keyboard for Sinhala.",
    "පෙළ අතින් ඇතුළත් කරන්න. සිංහල සඳහා Singlish හෝ තිරයේ යතුරු පුවරුව භාවිතා කරන්න.",
    "உரையைக் கைமுறையாக உள்ளிடவும். சிங்களத்திற்கு Singlish அல்லது திரை விசைப்பலகையைப் பயன்படுத்தவும்.",
  ],
  "reader.typedTitle": ["Title", "මාතෘකාව", "தலைப்பு"],
  "reader.createTyped": ["Create document", "ලේඛනය සාදන්න", "ஆவணத்தை உருவாக்கு"],
  "reader.uploadTab": ["Upload file", "ගොනුව උඩුගත කරන්න", "கோப்பைப் பதிவேற்று"],
  "reader.typeTab": ["Type manually", "අතින් ටයිප් කරන්න", "கைமுறையாகத் தட்டச்சு"],
  "reader.draftRestored": ["Your unfinished text was restored (saved automatically).", "ඔබ නිම නොකළ පෙළ නැවත ලබා දුනි (ස්වයංක්‍රීයව සුරැකිණි).", "முடிக்காத உங்கள் உரை மீட்டெடுக்கப்பட்டது (தானாகச் சேமிக்கப்பட்டது)."],
  "reader.draftDiscard": ["Clear", "මකන්න", "அழி"],
  "ed.autoSave":["Auto-save", "ස්වයංක්‍රීය සුරැකීම", "தானியங்கு சேமிப்பு"],
  "ed.autoSaved": ["Saved automatically", "ස්වයංක්‍රීයව සුරැකිණි", "தானாகச் சேமிக்கப்பட்டது"],
  "ed.autoSaveFailed": ["Auto-save failed. Check the connection.", "ස්වයංක්‍රීය සුරැකීම අසාර්ථකයි. සම්බන්ධතාවය පරීක්ෂා කරන්න.", "தானியங்கு சேமிப்பு தோல்வி. இணைப்பைச் சரிபார்க்கவும்."],
  "ed.autoSaveHint": [
    "Your changes are saved into one draft version a few seconds after you stop typing. Press Save to keep a permanent version.",
    "ලිවීම නැවැත්වූ තත්පර කිහිපයකට පසු වෙනස්කම් එක් කෙටුම්පත් අනුවාදයකට සුරැකේ. ස්ථිර අනුවාදයක් සඳහා සුරකින්න ඔබන්න.",
    "தட்டச்சை நிறுத்திய சில விநாடிகளில் மாற்றங்கள் ஒரு வரைவுப் பதிப்பில் சேமிக்கப்படும். நிரந்தரப் பதிப்புக்கு சேமி அழுத்தவும்.",
  ],
  "vh.autosaveDraft": ["Auto-saved draft", "ස්වයංක්‍රීය කෙටුම්පත", "தானியங்கு வரைவு"],
  "voice.tab":["Voice", "හඬ", "குரல்"],
  "voice.intro": [
    "Press record and speak, or upload a recording you already have. The words are written into the box below exactly as spoken. Then create the document.",
    "පටිගත කරන්න ඔබා කතා කරන්න, නැතහොත් ඔබ ළඟ ඇති පටිගත කිරීමක් උඩුගත කරන්න. කියූ වචන එලෙසම පහත කොටුවේ ලියැවේ. ඉන්පසු ලේඛනය සාදන්න.",
    "பதிவு செய்யை அழுத்திப் பேசுங்கள், அல்லது உங்களிடம் உள்ள பதிவைப் பதிவேற்றுங்கள். சொற்கள் பேசியபடியே கீழே எழுதப்படும். பின்னர் ஆவணத்தை உருவாக்குங்கள்.",
  ],
  "voice.start": ["Start recording", "පටිගත කිරීම අරඹන්න", "பதிவைத் தொடங்கு"],
  "voice.stop": ["Stop", "නවත්වන්න", "நிறுத்து"],
  "voice.listening": ["Listening", "සවන් දෙමින්", "கேட்கிறது"],
  "voice.hint": [
    "Choose the spoken language first (Sinhala, English or Tamil). Works in Chrome or Edge; speech is converted by the browser's speech service.",
    "පළමුව කතා කරන භාෂාව තෝරන්න (සිංහල, ඉංග්‍රීසි හෝ දෙමළ). Chrome හෝ Edge හි ක්‍රියා කරයි; කථනය බ්‍රවුසරයේ කථන සේවාව මගින් පෙළ බවට පත් කෙරේ.",
    "முதலில் பேசும் மொழியைத் தேர்ந்தெடுக்கவும் (சிங்களம், ஆங்கிலம் அல்லது தமிழ்). Chrome அல்லது Edge இல் செயல்படும்; பேச்சு உலாவியின் பேச்சுச் சேவையால் உரையாக்கப்படும்.",
  ],
  "voice.download": ["Download recording", "පටිගත කිරීම බාගන්න", "பதிவைப் பதிவிறக்கு"],
  "voice.unsupported": [
    "This browser has no speech recognition. Please open the app in Google Chrome or Microsoft Edge.",
    "මෙම බ්‍රවුසරයේ කථන හඳුනාගැනීම නොමැත. කරුණාකර Google Chrome හෝ Microsoft Edge හි විවෘත කරන්න.",
    "இந்த உலாவியில் பேச்சு அறிதல் இல்லை. Google Chrome அல்லது Microsoft Edge இல் திறக்கவும்.",
  ],
  "voice.denied": [
    "Microphone access was blocked. Allow the microphone in the browser address bar and try again.",
    "මයික්‍රොෆෝනයට ප්‍රවේශය අවහිර විය. ලිපින තීරුවෙන් මයික්‍රොෆෝනයට ඉඩ දී නැවත උත්සාහ කරන්න.",
    "ஒலிவாங்கி அணுகல் தடுக்கப்பட்டது. முகவரிப் பட்டியில் அனுமதித்து மீண்டும் முயலவும்.",
  ],
  "voice.langUnsupported": [
    "This browser cannot recognise speech in the chosen language. Try Google Chrome.",
    "මෙම බ්‍රවුසරයට තෝරාගත් භාෂාවේ කථනය හඳුනාගත නොහැක. Google Chrome උත්සාහ කරන්න.",
    "தேர்ந்த மொழியில் இந்த உலாவி பேச்சை அறிய முடியாது. Google Chrome முயலவும்.",
  ],
  "voice.network": [
    "Speech recognition needs an internet connection.",
    "කථන හඳුනාගැනීමට අන්තර්ජාල සම්බන්ධතාවයක් අවශ්‍යයි.",
    "பேச்சு அறிதலுக்கு இணைய இணைப்பு தேவை.",
  ],
  "voice.fromFile": ["Upload a recording or video", "පටිගත කිරීමක් හෝ වීඩියෝවක් උඩුගත කරන්න", "பதிவு அல்லது காணொளியைப் பதிவேற்று"],
  "voice.pressPlay": [
    "Press play on the clip to start writing it.",
    "ලිවීම ආරම්භ කිරීමට ක්ලිපයේ play ඔබන්න.",
    "எழுதத் தொடங்க காணொளியின் play ஐ அழுத்தவும்.",
  ],
  "reader.mediaFormats": [
    "Video clips and voice recordings (MP4, MOV, MP3, M4A, WAV, voice notes): the words spoken are written into a new document (Sinhala by default).",
    "වීඩියෝ ක්ලිප් සහ හඬ පටිගත කිරීම් (MP4, MOV, MP3, M4A, WAV, හඬ සටහන්): කියන වචන නව ලේඛනයකට ලියැවේ (පෙරනිමිය සිංහල).",
    "காணொளிகள் மற்றும் குரல் பதிவுகள் (MP4, MOV, MP3, M4A, WAV, குரல் குறிப்புகள்): பேசிய சொற்கள் புதிய ஆவணத்தில் எழுதப்படும் (இயல்பாக சிங்களம்).",
  ],
  "voice.transcribingFile": ["Writing the recording", "පටිගත කිරීම ලියමින්", "பதிவை எழுதுகிறது"],
  "voice.fileUnsupported": [
    "Writing an uploaded recording needs Google Chrome or Microsoft Edge version 135 or newer. Update the browser, or play the recording near the microphone and use Start recording.",
    "උඩුගත කළ පටිගත කිරීමක් ලිවීමට Google Chrome හෝ Microsoft Edge 135 හෝ ඊට නව සංස්කරණයක් අවශ්‍යයි. බ්‍රවුසරය යාවත්කාලීන කරන්න, නැතහොත් පටිගත කිරීම මයික්‍රොෆෝනය අසල වාදනය කර 'පටිගත කිරීම අරඹන්න' භාවිත කරන්න.",
    "பதிவேற்றிய பதிவை எழுத Google Chrome அல்லது Microsoft Edge 135 அல்லது புதிய பதிப்பு தேவை. உலாவியைப் புதுப்பிக்கவும், அல்லது பதிவை ஒலிவாங்கி அருகே இயக்கி 'பதிவைத் தொடங்கு' பயன்படுத்தவும்.",
  ],
  "voice.badFile": [
    "This audio file could not be played. Try MP3, M4A, WAV, OGG or WEBM.",
    "මෙම ශ්‍රව්‍ය ගොනුව වාදනය කළ නොහැක. MP3, M4A, WAV, OGG හෝ WEBM උත්සාහ කරන්න.",
    "இந்த ஒலிக் கோப்பை இயக்க முடியவில்லை. MP3, M4A, WAV, OGG அல்லது WEBM முயலவும்.",
  ],
  "voice.failed": ["Speech recognition stopped", "කථන හඳුනාගැනීම නතර විය", "பேச்சு அறிதல் நின்றது"],
  "reader.autoRewrite": [
    "Rewrite the content automatically after upload",
    "උඩුගත කිරීමෙන් පසු අන්තර්ගතය ස්වයංක්‍රීයව නැවත ලියන්න",
    "பதிவேற்றிய பின் உள்ளடக்கத்தைத் தானாக மீண்டும் எழுது",
  ],
  "reader.autoRewriteNeedsKey": [
    "Needs ANTHROPIC_API_KEY on the server. Without it, text is still extracted with offline OCR.",
    "සේවාදායකයේ ANTHROPIC_API_KEY අවශ්‍යයි. එය නොමැතිව වුවද පෙළ නොබැඳි OCR මගින් උපුටා ගැනේ.",
    "சேவையகத்தில் ANTHROPIC_API_KEY தேவை. அது இல்லாமலும் இணைப்பில்லா OCR மூலம் உரை பிரித்தெடுக்கப்படும்.",
  ],
  "err.OCR_UNREADABLE": [
    "The offline reader could not read this page. It reads printed text only; handwriting needs the Claude AI reader (set ANTHROPIC_API_KEY on the server).",
    "නොබැඳි කියවනයට මෙම පිටුව කියවිය නොහැකි විය. එය මුද්‍රිත පෙළ පමණක් කියවයි; අත් අකුරු සඳහා Claude AI කියවනය අවශ්‍යයි (සේවාදායකයේ ANTHROPIC_API_KEY සකසන්න).",
    "இணைப்பில்லா வாசிப்பானால் இந்தப் பக்கத்தைப் படிக்க முடியவில்லை. அது அச்சிட்ட உரையை மட்டுமே படிக்கும்; கையெழுத்துக்கு Claude AI வாசிப்பான் தேவை (சேவையகத்தில் ANTHROPIC_API_KEY அமைக்கவும்).",
  ],
  "err.NO_TEXT": ["Enter some text first.", "පළමුව පෙළක් ඇතුළත් කරන්න.", "முதலில் உரையை உள்ளிடவும்."],

  "share.expires":["Link expires", "සබැඳිය කල් ඉකුත් වේ", "இணைப்பு காலாவதியாகும்"],
  "share.downloadPdf": ["Download PDF", "PDF බාගන්න", "PDF ஐப் பதிவிறக்கு"],
  "share.notFound": ["This link has expired or does not exist.", "මෙම සබැඳිය කල් ඉකුත් වී හෝ නොපවතී.", "இந்த இணைப்பு காலாவதியானது அல்லது இல்லை."],
};

const IDX: Record<LangCode, number> = { en: 0, si: 1, ta: 2 };

type Ctx = { lang: LangCode; setLang: (l: LangCode) => void; t: (key: string, vars?: Record<string, string | number>) => string };
const I18nContext = createContext<Ctx | null>(null);

export function translate(lang: LangCode, key: string, vars?: Record<string, string | number>) {
  const entry = D[key];
  let s = entry ? entry[IDX[lang]] || entry[0] : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

/** Translate an API error code like "INVALID_PAGE_RANGE:x" into a message. */
export function errorMessage(lang: LangCode, err: unknown) {
  const code = err instanceof Error ? err.message : String(err ?? "");
  const base = code.split(":")[0];
  if (D[`err.${base}`]) return translate(lang, `err.${base}`);
  if (D[`err.${code}`]) return translate(lang, `err.${code}`);
  return `${translate(lang, "err.generic")}: ${code}`;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // Sinhala is the default application language.
  const [lang, setLangState] = useState<LangCode>("si");
  useEffect(() => {
    const saved = localStorage.getItem("sdr.lang") as LangCode | null;
    if (saved && saved in IDX) setLangState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: LangCode) => {
    setLangState(l);
    localStorage.setItem("sdr.lang", l);
  }, []);
  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  return <I18nContext value={{ lang, setLang, t }}>{children}</I18nContext>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

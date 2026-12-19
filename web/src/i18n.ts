// Arabic version of the website. English stays the single source in the pages and rules; this file translates the text
// as it appears on screen, including sentences made by the rules ("Send a team to S07"), and switches to right-to-left.
// Technical words that the team reads in English (YOLO11s, mAP50, GPS, S01...) are kept.
const D: Record<string, string> = {
  // navigation and home
  "AL DHAFRA · TATWEER": "الظفرة · تطوير", "Reports": "التقارير", "Live map": "الخريطة المباشرة", "Drones & insights": "المسيّرات والتحليلات",
  "Survey 1": "المسح 1", "Survey 2": "المسح 2", "SAMPLE DATA": "بيانات تجريبية", "PHONE LINKED": "الهاتف متصل", "LIVE": "مباشر", "OFFLINE": "غير متصل",
  "Built for Al Dhafra · Tatweer 2026": "صُمّم لمنطقة الظفرة · تطوير 2026", "Every metre": "كل متر", "of coast,": "من الساحل،", "watched from above,": "تحت المراقبة من الأعلى،", "cleaned in time.": "ويُنظَّف في وقته.",
  "A drone photographs the shoreline, our AI finds litter by type and oil sheens, ranks every site by urgency and tells clean-up teams where to go first. A second flight compares each site before and after.":
    "تصوّر طائرة مسيّرة الشاطئ، فيكتشف الذكاء الاصطناعي النفايات حسب نوعها وبقع الزيت، ويرتب المواقع حسب الأولوية، ويخبر فرق التنظيف بالموقع الذي تبدأ به. ثم تقارن رحلة ثانية كل موقع قبل التنظيف وبعده.",
  "Try the AI on a photo": "جرّب الذكاء الاصطناعي على صورة", "Connect a phone": "اربط هاتفًا", "Survey report": "تقرير المسح", "Review sites": "مراجعة المواقع",
  "of 15 sites surveyed": "من 15 موقعًا تم مسحها", "items found by the AI": "قطعة اكتشفها الذكاء الاصطناعي", "red sites · clean up now": "مواقع حمراء · تنظيف فوري", "oil emergencies": "حالات طوارئ زيت",
  "What the AI found": "ما اكتشفه الذكاء الاصطناعي", "ITEMS": "قطعة", "items": "قطعة", "Sites by urgency": "المواقع حسب الأولوية", "Oil emergency": "طوارئ زيت", "alert at once": "تنبيه فوري",
  "Clean up now": "تنظيف فوري", "Check soon": "فحص قريب", "Low priority": "أولوية منخفضة", "Waiting for review": "بانتظار المراجعة",
  "How well the AI was tested": "نتائج اختبار الذكاء الاصطناعي", "Same 37 photos as run 1": "نفس صور النموذج الأول (37)", "Oil photos": "صور الزيت", "Beach photos": "صور الشاطئ", "Drone beach photos": "صور الشاطئ من المسيّرة", "E-waste photos": "صور النفايات الإلكترونية", "Mixed litter (TACO)": "نفايات مختلطة (TACO)",
  "mAP50 on photos it never saw in training (run 4). Same 37-photo exam: run 1 scored 0.255.": "مقياس mAP50 على صور لم يتدرب عليها النموذج. في اختبار الصور الـ37 نفسها حصل النموذج الأول على 0.255.",
  "Survey comparison": "مقارنة المسحين", "Before and after": "قبل وبعد", "BEFORE · Survey 1": "قبل · المسح 1", "AFTER · Survey 2": "بعد · المسح 2", "more": "زيادة", "fewer": "انخفاض", "items at the": "في عدد القطع في", "sites flown twice ·": "مواقع صُوّرت مرتين ·",
  "Sample data: both surveys use different public test photos, so this shows the comparison tool, not a real clean-up.": "بيانات تجريبية: يستخدم المسحان صور اختبار عامة مختلفة، فهذا يعرض أداة المقارنة وليس تنظيفًا حقيقيًا.",
  "still there": "ما زالت موجودة", "cleared": "تم التنظيف", "clean": "نظيف", "new": "جديد", "not surveyed": "لم يُمسح", "Human review": "مراجعة بشرية", "Every site the drone sent": "كل المواقع التي أرسلتها المسيّرة",
  "All (": "الكل (", "Waiting (": "بانتظار المراجعة (", "Report": "التقرير", "● EMERGENCY · OIL": "● طوارئ · زيت", "Oil · emergency": "زيت · طوارئ", "Team sent": "أُرسل الفريق", "Send team": "أرسل الفريق", "False alarm": "إنذار خاطئ",
  "Telegram not set up, so no message was sent.": "لم يُربط تيليجرام بعد، لذلك لم تُرسل رسالة.",
  "MVP · A PHONE ACTS AS THE DRONE ·": "نموذج عملي أولي · الهاتف يقوم بدور المسيّرة ·", "SAMPLE SITES USE PUBLIC TEST PHOTOS ·": "المواقع التجريبية تستخدم صور اختبار عامة ·", "ROUTE SIMULATED ALONG AL MIRFA BEACH · AI MODEL": "المسار محاكاة على شاطئ المرفأ · النموذج",
  "Starts with sample results. New photos are analysed by our AI inside the browser, not on a server.": "يبدأ الموقع بنتائج تجريبية. تُحلَّل الصور الجديدة داخل المتصفح وليس على خادم.", "Undo": "تراجع",
  "Can't reach the Nawras Watch server.": "تعذر الوصول إلى خادم Nawras Watch.", "Connecting to the drone network…": "جارٍ الاتصال بشبكة المسيّرات…",
  "Fly Survey 1, clean up, then fly Survey 2 over the same points. The drag-to-compare view appears here.": "نفّذ المسح 1 ثم نظّف ثم نفّذ المسح 2 فوق النقاط نفسها، وستظهر المقارنة هنا.",
  // types and levels
  "oil sheen": "بقعة زيت", "Oil Sheen": "بقعة زيت", "e waste": "نفايات إلكترونية", "metal": "معدن", "plastic": "بلاستيك", "glass": "زجاج", "other": "أخرى", "paper": "ورق", "cloth": "قماش", "nothing": "لا شيء", "nothing found": "لا شيء", "none": "لا يوجد",
  "emergency": "طوارئ", "extra high": "عالية جدًا", "high": "عالية", "medium": "متوسطة", "low": "منخفضة", "EMERGENCY": "طوارئ", "HIGH": "عالية", "MEDIUM": "متوسطة", "INFO": "معلومة", "EMERGENCY: OIL": "طوارئ: زيت", "EMERGENCY: oil sheen found": "طوارئ: تم اكتشاف بقعة زيت",
  // drones page
  "Fleet · operations · intelligence": "الأسطول · العمليات · التحليل", "Drones in the air,": "مسيّرات في الجو،", "decisions": "وقرارات", "on the ground.": "على الأرض.", "Drones deployed": "المسيّرات العاملة", "LANDED": "هبطت", "READY": "جاهزة", "PLANNED": "مخطط لها", "IN FLIGHT": "في الجو",
  "Phone acting as drone (prototype)": "هاتف يقوم بدور المسيّرة", "· Survey 1": "· المسح 1", "· Survey 2": "· المسح 2", "sites photographed": "مواقع تم تصويرها", "shore covered (42 m strip)": "المساحة المغطاة (شريط 42 م)", "SIMULATED · PLANNED": "محاكاة · مخطط لها",
  "Al Mirfa - Ruwais coast": "ساحل المرفأ - الرويس", "45 min flight, 42 m photo strip at 30 m": "طيران 45 دقيقة، شريط تصوير 42 م من ارتفاع 30 م", "Marawah Biosphere Reserve shoreline": "ساحل محمية مروّح للمحيط الحيوي", "for protected-area patrols": "لدوريات المناطق المحمية",
  "Recommended actions": "الإجراءات الموصى بها", "What to do, in order": "ما يجب فعله بالترتيب", "actions": "إجراءات", "Map": "الخريطة", "Pattern noticer": "راصد الأنماط", "What the data is telling us": "ماذا تقول البيانات", "Items by beach zone": "القطع حسب منطقة الشاطئ",
  "Deploy a boom and absorbent pads, keep people out of the water, report to the environment authority. No automatic alert went out (Telegram not set up).": "استخدموا حاجزًا عائمًا ومواد ماصّة، وأبعدوا الناس عن الماء، وأبلغوا هيئة البيئة. لم يُرسل تنبيه آلي (تيليجرام غير مربوط).",
  "Deploy a boom and absorbent pads, keep people out of the water, report to the environment authority. Team was alerted automatically.": "استخدموا حاجزًا عائمًا ومواد ماصّة، وأبعدوا الناس عن الماء، وأبلغوا هيئة البيئة. تم تنبيه الفريق آليًا.",
  "Litter was seen in both surveys. Re-clean and check why (missed, or dumped again).": "ظهرت النفايات في المسحين. أعيدوا التنظيف وتحققوا من السبب (لم تُنظَّف أو أُلقيت من جديد).",
  "E-waste (batteries, electronics): team needs gloves and a separate bag; batteries must not go to landfill.": "نفايات إلكترونية (بطاريات وأجهزة): يحتاج الفريق إلى قفازات وكيس منفصل، ويجب ألا تذهب البطاريات إلى المكب.",
  "Fly Survey 2 after the clean-up": "نفّذوا المسح 2 بعد التنظيف", "A second flight over the same points proves what was cleared.": "رحلة ثانية فوق النقاط نفسها تُثبت ما تم تنظيفه.", "Add these photos to the next training run so it stops making this mistake.": "أضيفوا هذه الصور إلى التدريب القادم حتى لا يتكرر الخطأ.",
  "Dirty in both surveys. If this repeats, add a bin or a sign there.": "غير نظيفة في المسحين. إذا تكرر ذلك فضعوا حاوية أو لافتة هناك.", "Clean in Survey 1, dirty in Survey 2: likely fresh dumping or washed in by the tide.": "نظيف في المسح 1 وغير نظيف في المسح 2: غالبًا إلقاء جديد أو جلبه المد.",
  "Oil seen once": "رُصد الزيت مرة واحدة", "Waiting for data": "بانتظار البيانات", "Patterns appear once the drone has sent photos.": "تظهر الأنماط بعد أن ترسل المسيّرة الصور.",
  "Actions and patterns are simple rules applied to the real survey data, so every line can be traced back to a photo.": "الإجراءات والأنماط قواعد بسيطة تُطبَّق على بيانات المسح، لذلك يمكن إرجاع كل سطر إلى صورة.",
  "West": "الغرب", "Centre": "الوسط", "East": "الشرق", "Beach Bay - Mughira Park": "بيتش باي - حديقة المغيرة", "Mosque - Corniche": "المسجد - الكورنيش", "Promenade": "الممشى",
  // map
  "Live map ·": "الخريطة المباشرة ·", "Al Mirfa shoreline": "ساحل المرفأ", "of": "من", "sites surveyed · tap a dot to review it": "موقعًا تم مسحها · اضغط على نقطة لمراجعتها", "Oil": "زيت", "Low": "منخفضة", "Not yet": "ليس بعد", "Follow drone": "تتبّع المسيّرة", "Following drone": "جارٍ التتبّع", "Overview": "نظرة عامة",
  "ROUTE + DRONE PATH SIMULATED · IMAGERY ESRI": "المسار وحركة المسيّرة محاكاة · الصور من ESRI", "(simulated)": "(محاكاة)", "Score": "الدرجة", "Photo": "الصورة", "· change since last survey:": "· التغيّر منذ المسح السابق:", "Each item the AI found": "كل قطعة اكتشفها الذكاء الاصطناعي", "Photo location": "موقع الصورة",
  "The drone hasn't photographed this point in this survey yet.": "لم تصوّر المسيّرة هذه النقطة في هذا المسح بعد.",
  "West start (east of Beach Bay Hotel marina)": "بداية المسار غربًا (شرق مرسى فندق بيتش باي)", "Open sandy beach along Al Sinyar St": "شاطئ رملي مفتوح على شارع السنيار", "Shoreline continuing SE": "امتداد الساحل نحو الجنوب الشرقي", "Western edge of Mughira Park": "الطرف الغربي لحديقة المغيرة", "Waterline fronting Mughira Park": "خط الماء أمام حديقة المغيرة", "Wide beach east of Mughira Park": "شاطئ واسع شرق حديقة المغيرة",
  "Approaching Al Mughira Mosque waterfront": "قرب واجهة مسجد المغيرة البحرية", "Seaward of Al Mughira Mosque": "جهة البحر من مسجد المغيرة", "Inner bay curve": "انحناءة الخليج الداخلية", "Mid-point": "منتصف المسار", "Straightening eastward": "الامتداد شرقًا", "West of Al Mughira Beach plaza": "غرب ساحة شاطئ المغيرة", "Approaching Al Mughira Beach promenade": "قرب ممشى شاطئ المغيرة", "Fronting the promenade plaza": "أمام ساحة الممشى", "East of the promenade": "شرق الممشى",
  // link window
  "Phone connected": "تم ربط الهاتف", "Scan to fly the drone": "امسح الرمز لتشغيل المسيّرة", "Open your phone's camera and point it at the code. Keep this page open.": "افتح كاميرا هاتفك ووجّهها نحو الرمز، وأبقِ هذه الصفحة مفتوحة.", "Getting a code…": "جارٍ تجهيز الرمز…", "Copy the link instead": "انسخ الرابط بدلًا من ذلك", "Link copied": "تم نسخ الرابط",
  "The AI runs on the phone. The photo goes straight from the phone to this browser.": "يعمل الذكاء الاصطناعي على الهاتف، وتنتقل الصورة مباشرة من الهاتف إلى هذا المتصفح.", "Take a photo on the phone. It appears here as soon as the AI has checked it.": "التقط صورة بالهاتف، وستظهر هنا بعد أن يفحصها الذكاء الاصطناعي.", "Watch the website": "شاهد الموقع", "Close": "إغلاق", "Could not reach the linking service. Check the internet connection.": "تعذر الوصول إلى خدمة الربط. تحقق من الاتصال بالإنترنت.",
  // report
  "Preparing the report…": "جارٍ تجهيز التقرير…", "Back to the website": "العودة إلى الموقع", "Print or save as PDF": "اطبع أو احفظ بصيغة PDF", "Coastal survey report:": "تقرير مسح الساحل:", "Nawras Watch · made": "Nawras Watch · أُنشئ في", "sites surveyed": "مواقع تم مسحها", "items found": "قطع مكتشفة", "red sites": "مواقع حمراء", "Sites in order of urgency": "المواقع حسب الأولوية",
  "Site": "الموقع", "Status": "الحالة", "Found": "المكتشف", "Decision": "القرار", "Items by type": "القطع حسب النوع", "Type": "النوع", "Items": "العدد", "Urgency": "الأولوية", "Each site": "تفاصيل المواقع", "Found:": "المكتشف:", "Position:": "الإحداثيات:", "simulated": "محاكاة", "Photo:": "وقت الصورة:", "Confidence:": "نسبة الثقة:", "Decision:": "القرار:", "How to read this report": "كيف تقرأ هذا التقرير",
  "The AI (YOLO11s, trained on about 7,400 public photos and crops) marks items it is at least 25% sure about. It can miss small items in crowded scenes, so a person checks each site.": "يحدد الذكاء الاصطناعي (YOLO11s، تدرب على نحو 7,400 صورة عامة ومقطع) القطع التي يثق بها بنسبة 25% على الأقل. قد تفوته قطع صغيرة في المشاهد المزدحمة، لذلك يراجع شخص كل موقع.",
  "The GPS points are simulated.": "إحداثيات GPS محاكاة.", "Sites that you did not photograph yourself are sample results from public test photos.": "المواقع التي لم تصوّرها بنفسك هي نتائج تجريبية من صور اختبار عامة.",
  // drone page
  "Drone uplink": "رابط المسيّرة", "Connect Falcon 1": "اتصل بالمسيّرة Falcon 1", "Only the drone can send photos. Enter the drone key.": "المسيّرة وحدها ترسل الصور. أدخل مفتاح المسيّرة.", "Drone key": "مفتاح المسيّرة", "Wrong key.": "المفتاح غير صحيح.", "The key for this public website is": "مفتاح هذا الموقع العام هو", ". Photos are analysed inside your browser, not on a server.": ". تُحلَّل الصور داخل متصفحك وليس على خادم.", "Connect": "اتصال",
  "Falcon 1 · Uplink": "Falcon 1 · الإرسال", "CONNECTED TO NAWRAS WATCH": "متصل بنظام NAWRAS WATCH", "LINKED TO THE WEBSITE": "مرتبط بالموقع", "LINKING TO THE WEBSITE…": "جارٍ الربط بالموقع…", "NO LINK": "لا يوجد اتصال", "Survey 1 · before": "المسح 1 · قبل", "Survey 2 · after": "المسح 2 · بعد", "SITES SENT": "مواقع أُرسلت", "SIMULATED": "محاكاة", "REAL": "حقيقي", "· ✓ SENT": "· ✓ أُرسلت",
  "Hold the phone over the site and take the photo.": "ضع الهاتف فوق الموقع والتقط الصورة.", "Use this phone's real GPS": "استخدم GPS الحقيقي لهذا الهاتف", "No photo ready? Use a test photo the AI never trained on:": "ليست لديك صورة؟ استخدم صورة اختبار لم يتدرب عليها النموذج:", "Beach litter": "نفايات شاطئ", "E-waste": "نفايات إلكترونية", "Mission settings": "إعدادات المهمة", "Restart this survey": "إعادة بدء هذا المسح",
  "Retake": "إعادة التصوير", "Send to Nawras Watch": "أرسل إلى Nawras Watch", "Analysing in your browser…": "جارٍ التحليل في متصفحك…", "Transmitting & analysing…": "جارٍ الإرسال والتحليل…", "No GPS in this photo. The simulated point of this site is used.": "لا توجد إحداثيات في الصورة. تُستخدم النقطة المحاكاة لهذا الموقع.",
  "received ✓": "تم الاستلام ✓", "🚨 Oil sheen.": "🚨 بقعة زيت.", "Alert the team now (Telegram not set up).": "نبّه الفريق الآن (تيليجرام غير مربوط).", "Clean-up team alerted automatically.": "تم تنبيه فريق التنظيف آليًا.", "Next site": "الموقع التالي", "See it on the website": "شاهده على الموقع", "Saved on this phone. It will be sent when the link is back.": "محفوظة على هذا الهاتف، وستُرسل عند عودة الاتصال.", "Delivered to the linked website.": "وصلت إلى الموقع المرتبط.",
  "Saved on this device: works with no signal.": "محفوظ على هذا الجهاز: يعمل دون إنترنت.", "Loading the AI model:": "جارٍ تحميل نموذج الذكاء الاصطناعي:", "%. This happens once per visit.": "%. يحدث ذلك مرة واحدة في كل زيارة.", "Your photo is next.": "صورتك هي التالية.",
  "Location is blocked for this site. The simulated point is used.": "تحديد الموقع محظور لهذا الموقع الإلكتروني. تُستخدم النقطة المحاكاة.", "No GPS position yet. The simulated point is used.": "لا توجد إشارة GPS بعد. تُستخدم النقطة المحاكاة.",
  "AL MIRFA · AL DHAFRA · 24.10°N 53.51°E": "المرفأ · الظفرة",
};
const list = (s: string) => s.split(/(; |, )/).map((p) => (p === "; " || p === ", " ? "، " : tr(p))).join("");
const zone = (s: string) => s.replace(/^(\w+) \((.+)\)$/, (_, a, b) => `${tr(a)} (${tr(b)})`);
// sentences with numbers or site names in them
const P: [RegExp, (...m: string[]) => string][] = [
  [/^SAMPLE \+ (\d+) NEW$/, (n) => `تجريبية + ${n} جديدة`], [/^Score (\d+)$/, (n) => `الدرجة ${n}`], [/^\(score (\d+)\)$/, (n) => `(الدرجة ${n})`], [/^score (\d+)$/, (n) => `الدرجة ${n}`],
  [/^(\d+) (oil sheen|e waste|metal|plastic|glass|other|paper|cloth)$/, (n, t) => `${n} ${tr(t)}`], [/^(\d+) × (.+)$/, (n, t) => `${n} × ${tr(t)}`], [/^(oil sheen|e waste|metal|plastic|glass|other|paper|cloth) (\d+%?)(…?)$/, (t, n, e) => `${tr(t)} ${n}${e}`],
  [/^Team sent (.+)$/, (t) => `أُرسل الفريق ${t}`], [/^of ([\d.]+) km route$/, (n) => `من مسار طوله ${n} كم`], [/^([\d.]+) km$/, (n) => `${n} كم`], [/^([\d.]+) ha$/, (n) => `${n} هكتار`], [/^(\d+)s$/, (n) => `${n} ث`], [/^per site · last (.+)$/, (t) => `لكل موقع · آخر صورة ${t}`],
  [/^🚨 Oil sheen at (S\d+)$/, (s) => `🚨 بقعة زيت في ${s}`], [/^New drone photo · (S\d+)$/, (s) => `صورة جديدة من المسيّرة · ${s}`], [/^(emergency|score \d+) · tap to view on the map$/, (s) => `${tr(s)} · اضغط لعرضها على الخريطة`], [/^· tap to view on the map$/, () => "· اضغط لعرضها على الخريطة"],
  [/^Oil sheen at (S\d+): send oil containment now$/, (s) => `بقعة زيت في ${s}: أرسلوا معدات احتواء الزيت فورًا`], [/^Hotspot (S\d+-S\d+): one team for (\d+) neighbouring sites$/, (s, n) => `بؤرة نفايات ${s}: فريق واحد لـ ${n} مواقع متجاورة`], [/^(\d+) items in a row along the beach; one stop saves trips\.$/, (n) => `${n} قطعة متتابعة على الشاطئ، ومحطة واحدة توفّر الرحلات.`],
  [/^Send a team to (S\d+)$/, (s) => `أرسلوا فريقًا إلى ${s}`], [/^Check (S\d+)$/, (s) => `افحصوا ${s}`], [/^Found (.+) \(score (\d+)\)\.$/, (l, n) => `المكتشف: ${list(l)} (الدرجة ${n}).`], [/^Hazardous waste at (.+)$/, (s) => `نفايات خطرة في ${s}`], [/^Still dirty after clean-up: (.+)$/, (s) => `ما زالت غير نظيفة بعد التنظيف: ${s}`],
  [/^Teach the AI: (\d+) false alarm\(s\) \((.+)\)$/, (n, s) => `علّموا الذكاء الاصطناعي: ${n} إنذار خاطئ (${s})`], [/^(.+) is (\d+)% of everything found$/, (t, n) => `${tr(t.toLowerCase())}: ${n}% من كل ما اكتُشف`], [/^(\d+) of (\d+) items in Survey (\d)\. ?(.*)$/, (a, b, s, l) => `${a} من ${b} قطعة في المسح ${s}. ${l && list(l)}`],
  [/^Hotspot zone: (.+)$/, (z) => `المنطقة الأكثر تلوثًا: ${zone(z)}`], [/^(\d+) items from (\d+) site\(s\): West (\d+), Centre (\d+), East (\d+)\.$/, (a, b, w, c, e) => `${a} قطعة من ${b} مواقع: الغرب ${w}، الوسط ${c}، الشرق ${e}.`], [/^Oil seen (\d+) times$/, (n) => `رُصد الزيت ${n} مرات`],
  [/^At (.+)\. One sighting per site so far; if oil returns at the same spot it points to a leak or dumping\.$/, (s) => `في ${s}. رُصد مرة واحدة في كل موقع حتى الآن، وإذا عاد الزيت إلى المكان نفسه فقد يدل على تسرب أو إلقاء متعمد.`], [/^At (.+)\. Oil came back at (.+): that points to a leak or a boat dumping fuel, not a one-off\.$/, (s, r) => `في ${s}. عاد الزيت في ${r}: يدل ذلك على تسرب أو قارب يلقي الوقود، وليس حادثًا عابرًا.`],
  [/^(\d+)% (fewer|more) items in Survey 2$/, (n, w) => `القطع ${w === "more" ? "أكثر" : "أقل"} بنسبة ${n}% في المسح 2`], [/^At the (\d+) sites flown twice: (\d+) items before, (\d+) after\. Cleared: (.+)\.$/, (n, a, b, c) => `في ${n} مواقع صُوّرت مرتين: ${a} قطعة قبل و${b} بعد. مواقع تم تنظيفها: ${tr(c)}.`],
  [/^Litter keeps returning at (.+)$/, (s) => `النفايات تعود باستمرار في ${s}`], [/^New litter appeared at (.+)$/, (s) => `ظهرت نفايات جديدة في ${s}`], [/^Humans agreed with the AI on (\d+)% of reviewed sites$/, (n) => `وافق المراجعون على نتيجة الذكاء الاصطناعي في ${n}% من المواقع`], [/^(\d+) reviewed, (\d+) false alarm\(s\)\.$/, (a, b) => `${a} تمت مراجعتها، ${b} إنذار خاطئ.`],
  [/^Photo to decision: (.+) min on average$/, (n) => `من الصورة إلى القرار: ${n} دقيقة في المتوسط`], [/^Fastest (.+) min\. Oil emergencies skip the queue and alert at once\.$/, (n) => `الأسرع ${n} دقيقة. حالات الزيت تتجاوز الدور ويصدر تنبيهها فورًا.`],
  [/^highest urgency type: (\w+) \((.+)\)$/, (t, l) => `أعلى نوع أولوية: ${tr(t.replace("_", " "))} (${tr(l)})`], [/^\(real GPS from the (photo|phone)\)$/, (s) => `(GPS حقيقي من ${s === "photo" ? "الصورة" : "الهاتف"})`], [/^real GPS from the (photo|phone)$/, (s) => `GPS حقيقي من ${s === "photo" ? "الصورة" : "الهاتف"}`], [/^Real GPS from the (photo|phone): (.+)$/, (s, p) => `GPS حقيقي من ${s === "photo" ? "الصورة" : "الهاتف"}: \u2066${p}\u2069`],
  [/^(\d+) of (\d+) sites have real GPS; the others use simulated points\.$/, (a, b) => `${a} من ${b} مواقع لها إحداثيات حقيقية، والبقية نقاط محاكاة.`], [/^NO LINK: (\d+) PHOTOS? WAITING$/, (n) => `لا يوجد اتصال: ${n} صورة بانتظار الإرسال`],
  [/^Delete all photos of Survey (\d)\?$/, (n) => `هل تريد حذف كل صور المسح ${n}؟`],
  [/^((?:\d+ )?(?:oil sheen|e waste|metal|plastic|glass|other|paper|cloth)(?: \d+%?)?)((?:, (?:\d+ )?(?:oil sheen|e waste|metal|plastic|glass|other|paper|cloth)(?: \d+%?)?)+)(…?)$/, (a, b, e) => list(a + b) + e],
];

/** Translate one piece of text (unknown text is returned unchanged). */
export function tr(s: string): string {
  const t = s.trim(), hit = D[t];
  if (hit !== undefined) return s.replace(t, () => hit);
  for (const [re, f] of P) { const m = t.match(re); if (m) return s.replace(t, () => f(...m.slice(1))); }
  return s;
}

export const isArabic = () => localStorage.getItem("nw-lang") === "ar";
export function toggleLanguage() { localStorage.setItem("nw-lang", isArabic() ? "en" : "ar"); location.reload(); }

/** Switch the page to Arabic, right-to-left, and keep translating whatever appears. */
export function startArabic() {
  const html = document.documentElement; html.lang = "ar"; html.dir = "rtl";
  const font = document.createElement("link"); font.rel = "stylesheet"; font.href = "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap"; document.head.append(font);
  const ATTR = ["placeholder", "title", "aria-label", "alt"];
  const text = (n: Node) => { const v = n.nodeValue || ""; if (!/[A-Za-z]/.test(v)) return; const a = tr(v); if (a !== v) n.nodeValue = a; };
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) return text(n);
    if (!(n instanceof Element) || /^(SCRIPT|STYLE)$/.test(n.tagName)) return;
    for (const a of ATTR) { const v = n.getAttribute(a); if (v) { const x = tr(v); if (x !== v) n.setAttribute(a, x); } }
    n.childNodes.forEach(walk);
  };
  walk(document.body);
  new MutationObserver((l) => l.forEach((m) => { if (m.type === "childList") m.addedNodes.forEach(walk); else walk(m.target); }))
    .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
}

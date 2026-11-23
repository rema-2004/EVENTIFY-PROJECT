# الدليل الأكاديمي الشامل لتنسيق وتوثيق مشروع التخرج
### (معتمد وفق معايير اللجان الجامعية ونموذج التوثيق الحاصل على العلامة الكاملة A+)

---

## 📌 مقدمة إرشادية من لجان مشاريع التخرج
إعداد وتنسيق توثيق مشروع التخرج (Documentation) لا يقل أهمية عن بناء النظام البرمجي نفسه. التوثيق هو المرآة الأكاديمية والهندسية التي تعكس عمق العمل والالتزام بالمعايير العالمية لهندسة البرمجيات. هذا الدليل يستعرض بدقة كافة القواعد التنسيقية والشكلية والهيكلية المستخدمة في التوثيق النموذجي لمشروع التخرج، مفصلة فصلاً بفصل.

---

## 1. الإعدادات العامة لصفحات المستند (Page Geometry & Layout)

* **حجم الورق (Paper Size):** A4 قياسي (210 × 297 مم).
* **هوامش الصفحة (Margins):**
  * **Top (الأعلى):** 2.54 سم (1.0 بوصة).
  * **Bottom (الأسفل):** 2.54 سم (1.0 بوصة).
  * **Right (الأيمن):** 2.54 سم (1.0 بوصة).
  * **Left (الأيسر):** 2.54 سم (1.0 بوصة)، وفي حال التجليد الورقي الكرتوني/السلك يُفضل زيادته إلى **3.0 سم أو 1.25 بوصة (Gutter)** لتفادي اقتطاع الكلمات أثناء التجليد.
* **اتجاه الصفحة (Orientation):** عمودي (Portrait) لكافة صفحات التقرير، ويُسمح فقط بصفحة أفقية (Landscape) إذا كان هناك مخطط هيكلي ضخم مثل مخطط ERD أو DFD كبير الحجم.
* **ترقيم الصفحات (Page Numbering):**
  * **الموقع:** أسفل الصفحة في المنتصف تماماً (Bottom Center).
  * **صفحة الغلاف (Cover):** بدون رقم نهائياً.
  * **الصفحات التمهيدية (Preliminary Pages):** ترقيم لاتيني صغير (`i, ii, iii, iv, v...`) أو تُترك مخفية.
  * **متن التقرير (من بداية الشابتر الأول حتى نهاية المراجع):** أرقام عربية قياسية (`1, 2, 3, 4, ...`).

---

## 2. قواعد الخطوط والفقرات (Typography & Spacing)

### نوع الخط (Font Family):
* **متن النصوص والفقرات (Body Text):** `Times New Roman` (الخط الأكاديمي القياسي للطباعة والأبحاث).
* **العناوين الرئيسية والفرعية (Headings):** خطوط Sans-serif حديثة مثل `Calibri` أو `Arial` بلون داكن مميز، أو الاستمرار بـ `Times New Roman (Bold)`.

### أحجام الخطوط (Font Sizes):
* **عنوان الشابتر الرئيسي (Chapter Heading):** 16pt - 18pt (Bold, ALL CAPS).
* **عنوان المستوى الأول (Heading 1 مثل 1.1, 2.1):** 14pt (Bold, Title Case).
* **عنوان المستوى الثاني (Heading 2 مثل 1.1.1, 2.1.1):** 12pt - 13pt (Bold, Title Case).
* **العناوين المضمنة داخل الفقرات (Run-in Headings):** 12pt (Bold متبوع بنقطتين `:`).
* **متن النص العادي (Body Text):** 12pt (Regular).
* **تسميات الجداول والأشكال (Captions):** 10pt - 11pt (Italic أو Regular Bold).
* **نصوص الجداول الداخلية (Table Body):** 10pt - 11pt.
* **المعادلات الرياضية (Formulas):** 11pt - 12pt.

### تباعد الأسطر والفقرات (Spacing & Alignment):
* **تباعد الأسطر (Line Spacing):** 1.5 سطر (1.5 Line Spacing).
* **المسافة بين الفقرات (Paragraph Spacing):**
  * قبل الفقرة (Before): 0pt.
  * بعد الفقرة (After): 6pt إلى 8pt (يغني عن الضغط المتكرر على Enter).
* **المحاذاة (Alignment):** يُوصى أكاديمياً باستخدام **Justify (الضبط من الجانبين)** لتبدو أطراف الأسطر مستقيمة ومرتبة.
* **الألوان:** لون المتن أسود كامل (`#000000`)، ولون العناوين أزرق كحلي داكن (`Navy Blue / Steel Blue - #1F4E79`).

---

## 3. قواعد استخدام الأحرف الكبيرة والصغيرة (Capitalization Rules)

### أ) الأحرف الكبيرة بالكامل (ALL CAPS):
1. عناوين الفصول الرئيسية:
   * `CHAPTER 1: INTRODUCTION`
   * `CHAPTER 2: LITERATURE REVIEW`
   * `CHAPTER 4: ANALYSIS AND DESIGN`
   * `REFERENCES`
2. النصوص الرسمية على صفحة الغلاف:
   * `STUDENTS NAME:`
   * `BACHELOR'S DEGREE`
   * `INFORMATION TECHNOLOGY`
   * `AL-HUSSEIN BIN TALAL UNIVERSITY`
3. الاختصارات التقنية والمعيارية (Acronyms):
   * `AI`, `API`, `JWT`, `REST`, `ORM`, `RAG`, `FAISS`, `UML`, `ERD`, `DFD`, `UAT`, `CRUD`, `SQL`, `ACID`, `IAM`.

### ب) نمط عناوين الكتب (Title Case):
* **القاعدة:** يبدأ كل اسم وفعل وصفة وحال بحرف كبير، بينما تبقى أدوات الجر والعطف والتعريف صغيرة (`in, on, at, of, to, for, with, and, but, or, a, an, the`) إلا إذا جاءت في أول العنوان.
* **أين يُستخدم؟**
  * عناوين الأقسام الفرعية: `1.1 Project Background`، `3.1.2 System Design Phase`.
  * عناوين الفهارس: `Table of Contents`، `List of Tables`، `List of Figures`.
  * عناوين الأشكال والجداول: `Figure 4.0.1: Use Case Diagram for the Nestify Platform`.

### ج) نمط الجملة العادية (Sentence Case):
* **القاعدة:** الحرف الأول من بداية الجملة فقط كبير، والباقي أحرف صغيرة (ما عدا أسماء العلم والاختصارات).
* **أين يُستخدم؟**
  * كافة فقرات المتن العادية (Body Text).
  * شروحات الصور والواجهات: `Description: The main student portal for searching and filtering housing options...`.
  * النقاط الفرعية التابعة للقوائم النقطية (Bullet Points).

---

## 4. قواعد تسمية الجداول، الأشكال، والمعادلات (Captions & Objects)

### الجداول (Tables):
* **مكان التسمية:** **أعلى الجدول مباشرة (Top)**.
* **الصيغة:** `Table X.Y: Table Title in Title Case`
* **مثال:** `Table 2.1: Comparison between Nestify and Existing Solutions`
* **تنسيق الخلايا:** محاذاة في المنتصف أو اليسار، وتظليل صف الرأس (Header Row) بلون داكن مع خط نصي أبيض أو بارز.

### الأشكال والمخططات والواجهات (Figures):
* **مكان التسمية:** **أسفل الشكل مباشرة في المنتصف (Bottom Centered)**.
* **الصيغة:** `Figure X.Y.Z: Figure Name in Title Case`
* **مثال:** `Figure 4.0.1: Use Case Diagram for the Nestify Platform`
* **شاشات الواجهات (UI Screenshots):** يوضع أسفل الشكل فقرة تبدأ بكلمة `Description:` تشرح بإيجاز دور الشاشة ومدخلات ومخرجات المستخدم.

### المعادلات الرياضية (Mathematical Equations):
* توضع في سطر مستقل في المنتصف، مع كتابة المتغيرات بخط مائل (Italic) والمتجهات بخط عريض (Bold)، مثل:
  $$\text{Cosine Similarity} = \frac{\mathbf{u} \cdot \mathbf{v}}{\|\mathbf{u}\|_2 \times \|\mathbf{v}\|_2}$$

---

## 5. الهيكل والتنسيق التفصيلي فصلاً بفصل (Chapter-by-Chapter Guide)

### الصفحات التمهيدية (Front Matter):
1. **صفحة الغلاف (Cover Page):**
   * شعار الجامعة الرسمي ملوناً ومفرغاً في أعلى المنتصف.
   * اسم المشروع بخط عريض كبير جداً (22pt - 24pt Bold).
   * عبارة `STUDENTS NAME:` متبوعة بأسماء أعضاء الفريق كاملة (14pt Bold).
   * الدرجة الأكاديمية، اسم الكلية، اسم الجامعة، والسنة الأكاديمية (`2025/2026`) في أسفل الصفحة بتوسيط تام.
2. **إذن الاستخدام الأكاديمي (Permission to Use):**
   * العنوان: `PERMISSION TO USE` (16pt Bold ALL CAPS).
   * إقرار منح الجامعة حق فحص ونسخ المشروع لأغراض بحثية.
   * قائمة بأسماء المشرف والطلبة وأرقامهم الجامعية وإيميلاتهم الرسمية.
3. **الملخص (Abstract):**
   * العنوان: `Abstract` (16pt Bold Centered).
   * نص مكون من 4 إلى 5 فقرات مكثفة يغطي: المشكلة، الحل، المكدس البرمجي، خوارزميات الذكاء الاصطناعي، والنتائج المحققة.
4. **شكر وعرفان (Acknowledgement):**
   * العنوان: `Acknowledgement` (16pt Bold Centered).
   * فقرات لشكر الله تعالى، ثم الأستاذ المشرف، ثم الكلية والجامعة، ثم الأهل والعائلات، ثم الزملاء والأصدقاء.
5. **الفهارس (Indices):**
   * `Table of Contents`: فهرس الفصول والعناوين الفرعية مع خطوط النقاط وأرقام الصفحات على اليمين.
   * `List of Tables`: فهرس الجداول وأرقام صفحاتها.
   * `List of Figures`: فهرس الأشكال والمخططات وشاشات الواجهات.

---

### الفصل الأول: CHAPTER 1: INTRODUCTION
* **الترويسة:** `CHAPTER 1: INTRODUCTION` (16pt Bold, Navy Blue, ALL CAPS).
* **الفقرة التمهيدية:** مقدمة تشرح محتوى الشابتر وهيكليته.
* **الأقسام الأساسية:**
  * `1.1 Project Background`: الخلفية وسياق المشكلة والبيئة الجغرافية والمستهدفة مع أرقام موثقة بالمصادر `[1]`.
  * `1.2 Problem Statement`: المشاكل مقسمة لنقاط تبدأ بعبارات دالة عريضة (Bold Keyphrase) مثل `Inefficient Search:`.
  * `1.3 Project Objectives`:
    * الهدف العام (`General Objective`).
    * الأهداف التفصيلية (`Specific Objectives`) في نقاط مرقمة (1, 2, 3..).
  * `1.4 Project Significance`: أهمية النظام لكل فئة مستفيدة (للطلبة، للمؤجرين، للمجتمع والجامعة).
  * `1.5 Project Gantt Chart`: مخطط جانت الزمني لمراحل الـ SDLC خلال الفصل الدراسي (16 أسبوعاً).

---

### الفصل الثاني: CHAPTER 2: LITERATURE REVIEW
* **الترويسة:** `CHAPTER 2: LITERATURE REVIEW`.
* **الأقسام الأساسية:**
  * `2.1 Theoretical Background`: التأصيل النظري للأنظمة التقليدية، والأنظمة الرقمية، وأنظمة الذكاء الاصطناعي.
  * `2.2 Statistical Motivation`: إحصائيات السوق المحلي (نسبة انتشار الإنترنت والهواتف، نمو الدفع الإلكتروني، ودراسات نفسية/أكاديمية موثقة بمراجع).
  * `2.3 Related Applications`: دراسات حالة (Case Studies) لمشاريع وأنظمة منافسة محلياً وعالمياً مع صور لواجهاتها.
  * `2.4 Comparison Analysis`: جدول المقارنة الشامل (`Table 1: Comparison between Proposed System and Existing Solutions`).
  * `2.5 Conclusion`: استنتاج الفجوة السوقية والتقنية (Gap Analysis) التي يسدها المشروع.

---

### الفصل الثالث: CHAPTER 3: METHODOLOGY
* **الترويسة:** `CHAPTER 3: METHODOLOGY`.
* **الأقسام الأساسية:**
  * `3.1 Methodology Overview`: شرح منهجية التطوير (Agile / Scrum) وتبرير سبب اختيارها بدلاً من النماذج التقليدية مثل Waterfall.
  * تفصيل مراحل دورة حياة تطوير النظام (SDLC):
    * `3.1.1 Requirement Analysis Phases` (جمع المتطلبات والاستبيانات).
    * `3.1.2 System Design Phase` (النماذج الهندسية).
    * `3.1.3 Implementation Phase` (دورات التطوير Sprints).
    * `3.1.4 Testing and Validation Phase` (فحص البرمجيات).
    * `3.1.5 Deployment and Maintenance Phase` (الرفع السحابي).
  * مناقشة نقدية:
    * `3.2 Advantages of Agile Methodology` (المرونة، سرعة الإنجاز، سهولة التعديل).
    * `3.3 Disadvantages of Agile Methodology` (توسع النطاق Scope Creep، وتأخر التوثيق Documentation Debt وكيفية إدارتها).
  * `3.4 Chapter Summary`.

---

### الفصل الرابع: CHAPTER 4: ANALYSIS AND DESIGN
* **الترويسة:** `CHAPTER 4: ANALYSIS AND DESIGN`.
* **الجزء الأول: التحليل (4.1 Analysis):**
  * `4.1.1 Requirements Determination`:
    * الجدوى الفنية (`Technical Feasibility`).
    * أمن البيانات والخصوصية (`Data Security & Privacy`).
    * الأثر الاقتصادي والسوقي (`Market & Economic Impact`).
    * التحليل الرباعي (`4.1.1.4 SWOT Analysis`: نقاط القوة، الضعف، الفرص، والتهديدات).
  * `4.1.2 System's Requirements`:
    * متطلبات المستخدمين (`User Requirements`).
    * المتطلبات الوظيفية (`4.1.2.2.1 Functional Requirements`).
    * المتطلبات غير الوظيفية (`4.1.2.2.2 Non-Functional Requirements`).
* **الجزء الثاني: التصميم (4.2 Design):**
  * `4.2.1 Design Objectives` & `4.2.2 System Architecture` (شرح الطبقات: Presentation, Application, Data Layer).
  * `4.2.3 Logical Design`:
    * سيناريوهات المستخدم (`Scenarios`).
    * مخطط حالات الاستخدام (`Use Case Diagram`).
    * مخططات التتابع (`Sequence Diagrams`) لكافة العمليات الحساسة في النظام.
    * مخطط تدفق البيانات (`DFD Level 0 Context Diagram` ثم تفكيكها إلى `DFD Level 1`).
    * مخطط الكيانات والعلاقات (`ERD`) مع تفصيل الـ Attributes ومفاتيح PK و FK.
    * مخطط الفئات الكائنية (`Class Diagram`) ومخططات الأنشطة (`Activity Diagrams`).
  * `4.2.4 Physical Design`: جدول مواصفات بيئة العمل، الخوادم، اللغات والمكتبات (`Table 2`).

---

### الفصل الخامس: CHAPTER 5: IMPLEMENTATION
* **الترويسة:** `CHAPTER 5: IMPLEMENTATION`.
* **الأقسام الأساسية:**
  * `5.1 System Architecture & Technology Stack`: تفصيل كود وهندسة الـ Frontend والـ Backend، وفصل المهام (Separation of Concerns).
  * `5.2 AI-Driven Microservices Ecosystem`:
    * محرك المحادثة الآلي المعتمد على استرجاع البيانات (RAG Chatbot).
    * خوارزمية مطابقة المتجهات (Vector Space) ومعادلة التشابه الرياضي وجداول الأوزان.
    * نماذج الذكاء الاصطناعي لتصنيف الوسائط (DistilBERT + ResNet-18).
  * `5.3 Database, Operations & Financial Pipelines`: ربط الـ ORM وتتبع دورة حياة طلبات وتذاكر النظام، والمهام المجدولة (Cron Jobs).
  * `5.4 Identity & Authentication Flow`: تشفير كلمات المرور (Bcrypt)، حماية الرموز (JWT)، والربط مع Google OAuth 2.0.
  * `5.5 Technical Challenges, Diagnostics & Verification`: قسم **Bug Graveyard** لتوثيق التحديات البرمجية المعقدة وكيف تم التغلب عليها.
  * `5.6 Technical Foundation & Environment Overview`: تفصيل كافة اللغات وأطر العمل والـ APIs المبنية داخلياً والمسحوبة خارجياً.
  * `5.7 Project Interfaces`: عرض لقطات الشاشات الحقيقية (Screenshots) لكافة صفحات النظام مع التسمية والوصف التفصيلي (Description) أسفل كل واجهة.

---

### الفصل السادس: CHAPTER 6: EVALUATION AND TESTING
* **الترويسة:** `CHAPTER 6: EVALUATION AND TESTING`.
* **الأقسام الأساسية:**
  * `6.1 Introduction`: أهمية مرحلة التحقق والاختبار.
  * `6.2 Model Evaluation`: تقييم نماذج الذكاء الاصطناعي بالأرقام الدقيقة:
    * مقاييس الأداء: الدقة (Accuracy)، الاسترجاع (Recall)، مقياس F1-Score.
    * مصفوفات الالتباس (Confusion Matrices).
    * جدول الملخص الإحصائي الشامل للنماذج (`Table 4`).
  * `6.3 Testing Levels`:
    * فحص الوحدات المنفصلة (`Unit Testing`).
    * فحص التكامل بين الأنظمة والطبقات (`Integration Testing`).
    * فحص الأداء والضغط (`System & Stress Testing`).
    * اختبار قبول المستخدمين (`User Acceptance Testing - UAT`): استبيان تقييم المستخدمين الحقيقيين (19 طالباً) مدعماً بالرسوم البيانية (Pie Charts / Bar Charts).

---

### الفصل السابع: CHAPTER 7: CONCLUSION & FUTURE WORKS
* **الترويسة:** `CHAPTER 7: CONCLUSION`.
* **الأقسام الأساسية:**
  * `7.1 Conclusion`: خلاصة هندسية نهائية تبين نجاح المنصة وكيف تم حل نقاط الألم والمشاكل العشر الرئيسية المعرفة في البداية.
  * `7.2 Limitations`: محددات النظام والقيود التقنية والجغرافية الحالية بأمانة وموضوعية أكاديمية.
  * `7.3 Future Works`: خريطة الطريق المستقبلية للتطوير (مثل: تطبيق موبايل أصيل Native، جولات ثلاثية الأبعاد 360 بالواقع المعزز، التوسع الجغرافي، والدفع الإلكتروني البنكي المباشر).

---

### قائمة المراجع: REFERENCES
* **الترويسة:** كلمة `REFERENCES` في أعلى المنتصف (16pt Bold ALL CAPS).
* **أسلوب التوثيق:** أسلوب **IEEE Citation Style**:
  * ترتيب تصاعدي بأرقام داخل أقواس مربعة: `[1]`, `[2]`, `[3]`, ... حسب ترتيب ذكرها في المتن.
  * **أمثلة على التوثيق الصحيح:**
    * **مرجع موقع إنترنت / إحصائية رسمية:**
      `[1] Al-Hussein Bin Talal University, "Student Enrollment Statistics," 2024. [Online]. Available: https://www.ahu.edu.jo/.`
    * **مرجع كتاب أكاديمي معتمد:**
      `[11] I. Sommerville, "Software processes: Requirement engineering," in Software Engineering, 10th ed. Harlow, England: Pearson, 2016, ch. 2, pp. 45-68.`
    * **مرجع ورقة علمية / بحث محكم:**
      `[4] J. M. Conway et al., "Understanding the role of depressive symptoms in academic outcomes: A longitudinal study of college roommates," PLOS ONE, vol. 18, no. 6, Jun. 2023. [Online]. Available: https://doi.org/...`
    * **مرجع دليل أو إطار عمل تقني:**
      `[10] K. Schwaber and J. Sutherland, "The Scrum Guide: The Definitive Guide to Scrum: The Rules of the Game," 2020. [Online]. Available: https://scrumguides.org/.`

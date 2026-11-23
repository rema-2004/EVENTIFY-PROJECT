import os
import subprocess

html_content = """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <title>نموذج الخطة التربوية الفردية الشاملة (IEP)</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Tajawal:wght@400;500;700;800&display=swap');
        
        @page {
            size: A4;
            margin: 15mm 12mm 15mm 12mm;
            @bottom-right {
                content: counter(page);
            }
        }

        * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
        }

        body {
            font-family: 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, sans-serif;
            margin: 0;
            padding: 0;
            background-color: #f8fafc;
            color: #1e293b;
            line-height: 1.6;
            font-size: 13px;
        }

        .page-container {
            width: 100%;
            max-width: 900px;
            margin: 0 auto;
            background: #ffffff;
            padding: 25px 30px;
        }

        /* الطباعة */
        @media print {
            body {
                background: #ffffff;
                font-size: 12px;
            }
            .page-container {
                padding: 0;
                max-width: 100%;
            }
            .page-break {
                page-break-before: always;
            }
            .avoid-break {
                page-break-inside: avoid;
            }
        }

        /* الترويسة الرئيسية */
        .doc-header {
            border: 2px solid #1e3a8a;
            border-radius: 8px;
            padding: 15px;
            margin-bottom: 20px;
            background: linear-gradient(135deg, #f0f7ff 0%, #e0edfd 100%);
            display: flex;
            justify-content: space-between;
            align-items: center;
        }

        .header-col {
            flex: 1;
        }

        .header-center {
            flex: 2;
            text-align: center;
        }

        .header-title {
            font-size: 20px;
            font-weight: 800;
            color: #1e3a8a;
            margin: 0 0 5px 0;
        }

        .header-subtitle {
            font-size: 13px;
            font-weight: 600;
            color: #3b82f6;
            margin: 0;
        }

        .header-meta {
            font-size: 11px;
            color: #475569;
            line-height: 1.8;
        }

        /* الجداول العامة */
        table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 15px;
        }

        th, td {
            border: 1px solid #cbd5e1;
            padding: 7px 10px;
            text-align: right;
            font-size: 12px;
        }

        th {
            background-color: #f1f5f9;
            color: #1e3a8a;
            font-weight: 700;
        }

        .section-title {
            background: #1e3a8a;
            color: #ffffff;
            padding: 7px 14px;
            font-size: 14px;
            font-weight: 700;
            border-radius: 6px;
            margin: 20px 0 10px 0;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        .section-badge {
            background: #3b82f6;
            color: #ffffff;
            font-size: 11px;
            padding: 2px 8px;
            border-radius: 12px;
            font-weight: 500;
        }

        /* بطاقات المجالات */
        .domain-card {
            border: 1px solid #94a3b8;
            border-radius: 6px;
            margin-bottom: 20px;
            background: #ffffff;
            overflow: hidden;
            box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        }

        .domain-header {
            background: #1e40af;
            color: #ffffff;
            padding: 8px 14px;
            font-weight: 700;
            font-size: 13.5px;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }

        .domain-num {
            background: #ffffff;
            color: #1e40af;
            border-radius: 50%;
            width: 22px;
            height: 22px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 12px;
            font-weight: 800;
            margin-left: 8px;
        }

        .domain-body {
            padding: 12px 14px;
        }

        .field-group {
            margin-bottom: 10px;
        }

        .field-label {
            font-weight: 700;
            color: #0f172a;
            margin-bottom: 4px;
            font-size: 12px;
            display: block;
        }

        .dotted-line {
            border-bottom: 1px dotted #94a3b8;
            height: 24px;
            width: 100%;
            margin-bottom: 4px;
        }

        .dotted-box {
            border: 1px dashed #cbd5e1;
            border-radius: 4px;
            background-color: #fafafa;
            min-height: 55px;
            padding: 8px;
            margin-bottom: 10px;
        }

        .goals-table th {
            background-color: #e2e8f0;
            font-size: 11.5px;
            text-align: center;
        }

        .goals-table td {
            height: 32px;
            font-size: 11.5px;
        }

        .checkbox-item {
            display: inline-block;
            margin-left: 15px;
            font-size: 11.5px;
        }

        .checkbox-square {
            display: inline-block;
            width: 13px;
            height: 13px;
            border: 1.5px solid #475569;
            border-radius: 2px;
            vertical-align: middle;
            margin-left: 5px;
        }

        .signature-box {
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 10px;
            text-align: center;
            background: #f8fafc;
        }

        .sig-line {
            border-bottom: 1px dotted #475569;
            margin: 25px 15px 8px 15px;
        }

        .footer-note {
            font-size: 10.5px;
            color: #64748b;
            text-align: center;
            margin-top: 25px;
            padding-top: 10px;
            border-top: 1px solid #e2e8f0;
        }
    </style>
</head>
<body>

<div class="page-container">

    <!-- ترويسة الغلاف والبيانات الرسمية -->
    <div class="doc-header">
        <div class="header-col header-meta">
            <div><strong>المملكة / الدولة:</strong> ....................................</div>
            <div><strong>وزارة التربية والتعليم</strong></div>
            <div><strong>إدارة التربية الخاصة والتأهيل</strong></div>
            <div><strong>المركز / المدرسة:</strong> ....................................</div>
        </div>
        <div class="header-center">
            <h1 class="header-title">الخطة التربوية الفردية الشاملة (IEP)</h1>
            <h3 class="header-subtitle">تقرير تشخيصي وتأهيلي مفصل لولي أمر الطالب</h3>
            <div style="font-size: 11px; margin-top: 5px; font-weight: 600; color: #1e3a8a;">
                (تشخيص اضطراب طيف التوحد: بسيط إلى متوسط)
            </div>
        </div>
        <div class="header-col header-meta" style="text-align: left;">
            <div><strong>رقم الملف:</strong> ....................................</div>
            <div><strong>العام الدراسي:</strong> 20.... / 20....</div>
            <div><strong>تاريخ إعداد الخطة:</strong> ..... / ..... / 20....</div>
            <div><strong>موعد المراجعة:</strong> ..... / ..... / 20....</div>
        </div>
    </div>

    <!-- القسم الأول: بيانات الطالب الأساسية -->
    <div class="section-title">
        <span>القسم الأول: المعلومات العامة والبيانات الديموغرافية للطالب</span>
        <span class="section-badge">سري وخاص بولي الأمر وفريق العمل</span>
    </div>

    <table>
        <tr>
            <th style="width: 15%;">اسم الطالب الرباعي:</th>
            <td style="width: 35%;">...........................................................................</td>
            <th style="width: 15%;">الرقم الوطني / المدني:</th>
            <td style="width: 35%;">...........................................................................</td>
        </tr>
        <tr>
            <th>تاريخ الميلاد:</th>
            <td>..... / ..... / .......... م</td>
            <th>العمر الزمني:</th>
            <td>...... سنوات و ...... أشهر</td>
        </tr>
        <tr>
            <th>الصف / المستوى:</th>
            <td>...........................................................................</td>
            <th>لغة التواصل الأساسية:</th>
            <td>
                <span class="checkbox-item"><span class="checkbox-square"></span> لفظية</span>
                <span class="checkbox-item"><span class="checkbox-square"></span> غير لفظية (إشارة/صور)</span>
                <span class="checkbox-item"><span class="checkbox-square"></span> تواصل معزز (AAC)</span>
            </td>
        </tr>
        <tr>
            <th>اسم ولي الأمر / الصلة:</th>
            <td>...........................................................................</td>
            <th>رقم هاتف التواصل:</th>
            <td>...........................................................................</td>
        </tr>
        <tr>
            <th>عنوان السكن:</th>
            <td colspan="3">.....................................................................................................................................................................................</td>
        </tr>
    </table>

    <!-- القسم الثاني: بيانات التشخيص والتقييم الأولي -->
    <div class="section-title">
        <span>القسم الثاني: ملخص التشخيص المعتمد ومصادر التقييم النمائي</span>
        <span class="section-badge">المرجعية الإكلينيكية</span>
    </div>

    <table>
        <tr>
            <th style="width: 20%;">التشخيص الطبي / النفسي:</th>
            <td style="width: 45%;">اضطراب طيف التوحد (Autism Spectrum Disorder)</td>
            <th style="width: 15%;">درجة الشدة:</th>
            <td style="width: 20%;">
                <span class="checkbox-item"><span class="checkbox-square"></span> المستوى 1 (بسيط)</span><br>
                <span class="checkbox-item"><span class="checkbox-square"></span> المستوى 2 (متوسط)</span>
            </td>
        </tr>
        <tr>
            <th>الجهة المشخصة وتاريخه:</th>
            <td>........................................................ (تاريخ: ..../..../........)</td>
            <th>حالات مصاحبة (إن وجدت):</th>
            <td>...........................................................................</td>
        </tr>
    </table>

    <table style="margin-top: 8px;">
        <thead>
            <tr>
                <th style="width: 30%;">المقياس / أداة التقييم المطبقة</th>
                <th style="width: 20%;">تاريخ التطبيق</th>
                <th style="width: 25%;">الدرجة / النتيجة المحققة</th>
                <th style="width: 25%;">القائم بالتقييم</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td>مقياس فاينلاند للسلوك التكيفي (Vineland)</td>
                <td>..... / ..... / 20....</td>
                <td>................................................</td>
                <td>................................................</td>
            </tr>
            <tr>
                <td>مقياس كارز (CARS-2) أو جيليام (GARS-3)</td>
                <td>..... / ..... / 20....</td>
                <td>................................................</td>
                <td>................................................</td>
            </tr>
            <tr>
                <td>الملف الحسي الشامل (Sensory Profile-2)</td>
                <td>..... / ..... / 20....</td>
                <td>................................................</td>
                <td>................................................</td>
            </tr>
            <tr>
                <td>تقييم السلوك اللغوي (VB-MAPP / ABLLS-R)</td>
                <td>..... / ..... / 20....</td>
                <td>................................................</td>
                <td>................................................</td>
            </tr>
            <tr>
                <td>أداة أخرى: ................................................</td>
                <td>..... / ..... / 20....</td>
                <td>................................................</td>
                <td>................................................</td>
            </tr>
        </tbody>
    </table>

    <!-- القسم الثالث: أعضاء فريق إعداد الخطة -->
    <div class="section-title">
        <span>القسم الثالث: أعضاء فريق الخطة التربوية الفردية وتخصصاتهم</span>
        <span class="section-badge">فريق متعدد التخصصات</span>
    </div>

    <table>
        <thead>
            <tr>
                <th style="width: 25%;">الدور / الصفة المهنية</th>
                <th style="width: 35%;">اسم الأخصائي / العضو</th>
                <th style="width: 20%;">رقم الهاتف / البريد</th>
                <th style="width: 20%;">التوقيع والاعتماد</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td><strong>أخصائي التربية الخاصة (منسق الخطة)</strong></td>
                <td>...................................................................</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>أخصائي علاج النطق واللغة</strong></td>
                <td>...................................................................</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>أخصائي العلاج الوظيفي (OT)</strong></td>
                <td>...................................................................</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>أخصائي تعديل السلوك / النفسي</strong></td>
                <td>...................................................................</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>معلم الفصل / معلم الدمج</strong></td>
                <td>...................................................................</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>ولي أمر الطالب (الأب / الأم)</strong></td>
                <td>...................................................................</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
        </tbody>
    </table>

    <div class="page-break"></div>

    <!-- القسم الرابع: المجالات النمائية والتربوية الـ 13 -->
    <div class="section-title" style="margin-top: 10px;">
        <span>القسم الرابع: تفصيل الأهداف والمجالات النمائية والتربوية الـ (13)</span>
        <span class="section-badge">جوهر الخطة التربوية الفردية</span>
    </div>
    <div style="font-size: 11px; color: #475569; margin-bottom: 15px;">
        * يُعبأ هذا النموذج لكل مجال من المجالات استناداً إلى نتائج التقييم والملاحظة المباشرة، مع تحديد الأهداف الإجرائية القابلة للقياس (SMART).
    </div>

    <!-- المجال 1: الإدراكي والمعرفي -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">1</span> <strong>المجال الإدراكي / المعرفي (Cognitive Domain)</strong></div>
            <div style="font-size: 11px;">(الفرز، التصنيف، المطابقة، التسلسل، حل المشكلات البسيطة)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء (Present Level of Performance):</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. نقاط القوة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. الاحتياجات التربوية ذات الأولوية:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية (SMART Objectives):</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>1-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>1-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>1-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. الاستراتيجيات والوسائل المقترحة:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. خطة التعميم المنزلي وتوجيه الأسرة:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- المجال 2: التواصلي واللغوي -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">2</span> <strong>المجال التواصلي واللغوي (Communication & Language Domain)</strong></div>
            <div style="font-size: 11px;">(اللغة الاستقبالية، اللغة التعبيرية، الطلب الوظيفي، التواصل المعزز/البديل)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. نقاط القوة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. الاحتياجات ذات الأولوية:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>2-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>2-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>2-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. استراتيجيات التخاطب والوسائل:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. التحفيز اللغوي في البيئة المنزلية:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <div class="page-break"></div>

    <!-- المجال 3: الأكاديمي الوظيفي -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">3</span> <strong>المجال الأكاديمي الوظيفي (Functional Academic Domain)</strong></div>
            <div style="font-size: 11px;">(القراءة الوظيفية، الكتابة ونسخ الكلمات الحيوية، الحساب والعد الوظيفي)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. نقاط القوة الأكاديمية:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. الاحتياجات الأكاديمية:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>3-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>3-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>3-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. الأساليب والوسائل التعليمية:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. الدعم والمراجعة المنزلية:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- المجال 4: الحسي والتنظيم العصبي -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">4</span> <strong>المجال الحسي والتنظيم العصبي (Sensory Processing Domain)</strong></div>
            <div style="font-size: 11px;">(التحسس اللمسي، السمعي، البصري، الحركي، الدهليزي، الحس العميق)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء والملف الحسي:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. المثيرات المزعجة / المهدئة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. احتياجات التنظيم الحسي:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>4-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>4-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>4-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. أدوات الحمية الحسية (Sensory Diet):</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. تهيئة البيئة المنزلية الحسية:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <div class="page-break"></div>

    <!-- المجال 5: السلوكي والانفعالي -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">5</span> <strong>المجال السلوكي والانفعالي (Emotional & Behavioral Domain)</strong></div>
            <div style="font-size: 11px;">(تنظيم الانفعالات، التعبير عن الغضب، تقبل التغيير والانتقال، خفض السلوك غير التكيفي)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء وتحديد السلوكيات المستهدفة:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. المعززات والمحفزات الفعالة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. الوظيفة السلوكية المتوقعة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>5-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>5-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>5-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. خطة الدعم السلوكي الإيجابي (PBS):</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. التوجيهات الوالدية للتعامل مع النوبات:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- المجال 6: الاجتماعي والتفاعل مع الأقران -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">6</span> <strong>المجال الاجتماعي والتفاعل مع الأقران (Social Interaction Domain)</strong></div>
            <div style="font-size: 11px;">(تبادل الأدوار، الاستجابة للتحية، التواصل البصري الاجتماعي، المشاركة)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء الاجتماعي:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. نقاط القوة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. المهارات الاجتماعية المستهدفة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>6-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>6-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>6-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. الاستراتيجيات (قصص اجتماعية، نمذجة):</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. خطة الدمج الأسري مع الأقارب والأصدقاء:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <div class="page-break"></div>

    <!-- المجال 7: العناية بالذات والاستقلالية -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">7</span> <strong>مجال العناية بالذات والاستقلالية (Self-Care & Independence)</strong></div>
            <div style="font-size: 11px;">(استخدام دورة المياه، تناول الطعام، ارتداء الملابس، النظافة الشخصية)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء الاستقلالي:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. المهارات المتقنة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. احتياجات العناية بالذات:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>7-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>7-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>7-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. تحليل المهارات والجداول البصرية:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. خطة التدريب المنزلي والتمكين اليومي:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- المجال 8: الحركي الدقيق والتآزر البصري الحركي -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">8</span> <strong>المجال الحركي الدقيق (Fine Motor & Visual-Motor Domain)</strong></div>
            <div style="font-size: 11px;">(قبضة القلم، استخدام المقص، تزرير الملابس، اللضم، التشكيل بالمعجون)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء الحركي الدقيق:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. نقاط القوة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. الاحتياجات التأهيلية الحركية:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>8-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>8-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>8-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. أدوات العلاج الوظيفي المقترحة:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. أنشطة تقوية عضلات الأصابع بالمنزل:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <div class="page-break"></div>

    <!-- المجال 9: الحركي الكبير والتوازن الجسدي -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">9</span> <strong>المجال الحركي الكبير والتوازن (Gross Motor Domain)</strong></div>
            <div style="font-size: 11px;">(المشي، الجري، صعود الدرج، القفز، التوازن والتآزر الثنائي)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للأداء الحركي العام:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. نقاط القوة البدنية:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. الصعوبات الحركية والتوازن:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>9-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>9-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>9-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. برامج التربية البدنية المعدلة:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. الأنشطة الحركية والرياضية الأسرية:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- المجال 10: مهارات اللعب والترفيه -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">10</span> <strong>مجال مهارات اللعب والترفيه (Play & Leisure Skills)</strong></div>
            <div style="font-size: 11px;">(اللعب الوظيفي، اللعب التخيلي، الحد من النمطية، استثمار وقت الفراغ)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي في أنماط اللعب المفضلة:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. الألعاب المحببة للطالب:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. المظاهر النمطية المراد معالجتها:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>10-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>10-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>10-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. استراتيجيات تنمية اللعب (Floortime):</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. اللعب التفاعلي المنزلي مع الأسرة:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <div class="page-break"></div>

    <!-- المجال 11: السلامة الشخصية والوعي بالمخاطر -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">11</span> <strong>مجال السلامة الشخصية والوعي البيئي (Safety & Awareness)</strong></div>
            <div style="font-size: 11px;">(مخاطر الشارع، لمس الأسطح الساخنة، التعامل مع الغرباء، طلب النجدة)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للوعي بالمخاطر:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. استجابات الأمان الحالية:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. المخاطر الحرجة التي تهدد سلامته:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>11-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>11-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>11-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. تدريبات المحاكاة وإشارات الأمان:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. تأمين المنزل وتوعية أفراد الأسرة:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- المجال 12: السلوك التكيفي والممارسات اليومية -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">12</span> <strong>مجال السلوك التكيفي والممارسات اليومية (Adaptive Behavior)</strong></div>
            <div style="font-size: 11px;">(زيارة الأماكن العامة، الذهاب للمستشفى والحلاق، التسوق، ركوب السيارة)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي للتكيف في الأماكن المجتمعية:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. المواقف التي يتقبلها الطالب:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. المواقف المجتمعية الضاغطة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>12-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>12-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>12-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. تقنيات إزالة التحسس التدريجي:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. برنامج الرحلات والمشاوير التدريبية:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <div class="page-break"></div>

    <!-- المجال 13: التهيئة المهنية وما قبل المهنية -->
    <div class="domain-card avoid-break">
        <div class="domain-header">
            <div><span class="domain-num">13</span> <strong>مجال التهيئة والمهارات قبل المهنية (Pre-Vocational Domain)</strong></div>
            <div style="font-size: 11px;">(إتمام المهمة باستقلالية، تنظيم مكان العمل، الصبر على الجلوس، اتباع التعليمات)</div>
        </div>
        <div class="domain-body">
            <div class="field-group">
                <span class="field-label">أ. المستوى الحالي في أداء المهام المنظمة:</span>
                <div class="dotted-box"></div>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">ب. زمن البقاء على المهمة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ج. المهارات التنظيمية المستهدفة:</span>
                    <div class="dotted-box" style="min-height: 45px;"></div>
                </div>
            </div>
            <div class="field-group">
                <span class="field-label">د. الهدف بعيد المدى (السنوي):</span>
                <div class="dotted-line"></div>
            </div>
            <div class="field-group">
                <span class="field-label">هـ. الأهداف قصيرة المدى والإجرائية:</span>
                <table class="goals-table">
                    <thead>
                        <tr>
                            <th style="width: 8%;">الرقم</th>
                            <th style="width: 47%;">نص الهدف الإجرائي القابل للقياس</th>
                            <th style="width: 20%;">معيار الإتقان والتحقق</th>
                            <th style="width: 15%;">تاريخ الإنجاز</th>
                            <th style="width: 10%;">الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>13-1</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>13-2</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                        <tr><td>13-3</td><td></td><td></td><td></td><td>□ محقق □ مستمر</td></tr>
                    </tbody>
                </table>
            </div>
            <div style="display: flex; gap: 10px;">
                <div style="flex: 1;">
                    <span class="field-label">و. نظام صواني العمل (TEACCH System):</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
                <div style="flex: 1;">
                    <span class="field-label">ز. المهام والواجبات المنزلية الوظيفية:</span>
                    <div class="dotted-box" style="min-height: 40px;"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- القسم الخامس: جدول الخدمات المساندة المعتمدة -->
    <div class="section-title">
        <span>القسم الخامس: مصفوفة الخدمات المساندة المعتمدة</span>
        <span class="section-badge">التدخل التأهيلي المساند</span>
    </div>

    <table>
        <thead>
            <tr>
                <th style="width: 25%;">نوع الخدمة المساندة</th>
                <th style="width: 18%;">التكرار والمدة أسبوعياً</th>
                <th style="width: 18%;">طريقة تقديم الخدمة</th>
                <th style="width: 21%;">مكان تقديم الخدمة</th>
                <th style="width: 18%;">اسم الأخصائي المسؤول</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td><strong>جلسات التربية الخاصة الفردية</strong></td>
                <td>...... جلسات (...... دقيقة)</td>
                <td>□ فردي □ دمجي</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>علاج النطق واللغة (Speech)</strong></td>
                <td>...... جلسات (...... دقيقة)</td>
                <td>□ فردي □ جماعي</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>العلاج الوظيفي (OT)</strong></td>
                <td>...... جلسات (...... دقيقة)</td>
                <td>□ فردي □ غرفة حسية</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>تحليل السلوك التطبيقي (ABA)</strong></td>
                <td>...... جلسات (...... دقيقة)</td>
                <td>□ بيئي مدمج □ مكتبي</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>التربية البدنية المعدلة</strong></td>
                <td>...... جلسات (...... دقيقة)</td>
                <td>□ جماعي □ موجه</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
            <tr>
                <td><strong>خدمة أخرى: ............................</strong></td>
                <td>...... جلسات (...... دقيقة)</td>
                <td>□ فردي □ جماعي</td>
                <td>.......................................</td>
                <td>.......................................</td>
            </tr>
        </tbody>
    </table>

    <div class="page-break"></div>

    <!-- القسم السادس: التعديلات والتسهيلات والوسائل المعينة -->
    <div class="section-title" style="margin-top: 10px;">
        <span>القسم السادس: التعديلات البيئية والتسهيلات المقررة (Accommodations)</span>
        <span class="section-badge">مواءمة البيئة الصفية والاختبارية</span>
    </div>

    <table>
        <thead>
            <tr>
                <th style="width: 30%;">المجال والتسهيل</th>
                <th style="width: 50%;">الإجراءات والتعديلات المقترحة والمطلوبة</th>
                <th style="width: 20%;">مدى الحاجة</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td><strong>البيئة الصفية والمكانية:</strong></td>
                <td>
                    □ تقليل المشتتات البصرية والسمعية &nbsp;&nbsp; □ مقعد قريب من المعلم<br>
                    □ تخصيص ركن هادئ للتهدئة الحسية &nbsp;&nbsp;&nbsp; □ وسادة حسية / مسند قدمين
                </td>
                <td>□ دائم □ مؤقت</td>
            </tr>
            <tr>
                <td><strong>طريقة تقديم التعليمات:</strong></td>
                <td>
                    □ تدعيم الأمر اللفظي بالصور (Visuals) &nbsp;&nbsp; □ تجزئة الأوامر لخطوات<br>
                    □ استخدام استراتيجية "أولاً / ثم" &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; □ إتاحة وقت إضافي للاستجابة
                </td>
                <td>□ دائم □ مؤقت</td>
            </tr>
            <tr>
                <td><strong>التقييم والاختبارات:</strong></td>
                <td>
                    □ وقت إضافي (25% - 50%) &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; □ فترات راحة حركية بين الأسئلة<br>
                    □ قراءة الأسئلة وتبسيط الصياغة &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; □ قاعة اختبار منفردة وهادئة
                </td>
                <td>□ دائم □ مؤقت</td>
            </tr>
            <tr>
                <td><strong>التكنولوجيا والوسائل المعينة:</strong></td>
                <td>
                    □ مؤقت بصري (Time Timer) &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; □ سماعات عازلة للضوضاء<br>
                    □ جهاز لوحي للتواصل (AAC Tablet) &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; □ مقابض أقلام طبية مرنة
                </td>
                <td>□ دائم □ مؤقت</td>
            </tr>
        </tbody>
    </table>

    <!-- القسم السابع: آلية التقويم ومواعيد المتابعة -->
    <div class="section-title">
        <span>القسم السابع: آلية التقويم والتقارير المرحلية وجدول متابعة الأسرة</span>
        <span class="section-badge">الشراكة والتغذية الراجعة</span>
    </div>

    <table>
        <thead>
            <tr>
                <th style="width: 20%;">فترة التقرير</th>
                <th style="width: 25%;">التاريخ المستهدف</th>
                <th style="width: 35%;">أداة ونوع التقويم</th>
                <th style="width: 20%;">حضور وموافقة ولي الأمر</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td><strong>المراجعة الأولى (الربعية)</strong></td>
                <td>..... / ..... / 20....</td>
                <td>تقرير أداء مرحلي ومراجعة بطاقات الملاحظة</td>
                <td>□ تم الاجتماع □ توقيع: ..........</td>
            </tr>
            <tr>
                <td><strong>المراجعة الثانية (نصف السنوية)</strong></td>
                <td>..... / ..... / 20....</td>
                <td>إعادة قياس الأهداف وتعديل ما يلزم من إجراءات</td>
                <td>□ تم الاجتماع □ توقيع: ..........</td>
            </tr>
            <tr>
                <td><strong>المراجعة الثالثة (الربعية)</strong></td>
                <td>..... / ..... / 20....</td>
                <td>تقرير تقدم مهارات التعميم الصفي والمنزلي</td>
                <td>□ تم الاجتماع □ توقيع: ..........</td>
            </tr>
            <tr>
                <td><strong>التقييم الختامي الشامل</strong></td>
                <td>..... / ..... / 20....</td>
                <td>تقرير الإنجاز السنوي وخطة الانتقال للعام التالي</td>
                <td>□ تم الاجتماع □ توقيع: ..........</td>
            </tr>
        </tbody>
    </table>

    <!-- القسم الثامن: إقرار ولي الأمر والاعتماد الرسمي -->
    <div class="section-title">
        <span>القسم الثامن: إقرار وموافقة ولي الأمر والاعتمادات الإدارية</span>
        <span class="section-badge">الموافقة القانونية والتنفيذية</span>
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background-color: #f8fafc; margin-bottom: 15px; font-size: 11.5px; line-height: 1.8;">
        <strong>إقرار ولي الأمر:</strong><br>
        أقر أنا ولي أمر الطالب الموضح اسمه أعلاه بأنني قد اجتمعت بفريق إعداد الخطة التربوية الفردية، واطلعت على نتائج التقييم الشامل، ونوقشت معي أهداف المجالات الـ (13) والخدمات المساندة والتسهيلات المقترحة.
        <br>
        <span class="checkbox-item"><span class="checkbox-square"></span> أوافق على تطبيق هذه الخطة كما وردت بكامل بنودها.</span><br>
        <span class="checkbox-item"><span class="checkbox-square"></span> أوافق مع التحفظ على البنود التالية: .............................................................................................................</span>
    </div>

    <table style="margin-top: 10px;">
        <tr>
            <td style="width: 33.3%;" class="signature-box">
                <strong>ولي أمر الطالب</strong><br>
                الاسم: ...........................................<br>
                التوقيع: <div class="sig-line"></div>
                التاريخ: ..... / ..... / 20....
            </td>
            <td style="width: 33.3%;" class="signature-box">
                <strong>أخصائي التربية الخاصة (المنسق)</strong><br>
                الاسم: ...........................................<br>
                التوقيع: <div class="sig-line"></div>
                التاريخ: ..... / ..... / 20....
            </td>
            <td style="width: 33.3%;" class="signature-box">
                <strong>مدير المدرسة / المركز (الاعتماد)</strong><br>
                الاسم: ...........................................<br>
                الختم والتوقيع: <div class="sig-line"></div>
                التاريخ: ..... / ..... / 20....
            </td>
        </tr>
    </table>

    <div class="footer-note">
        وثيقة تربوية رسمية خاصة بالتربية الخاصة والتأهيل | نموذج معتمد وفق معايير برامج التدخل الفردي (IEP) لاضطراب طيف التوحد
    </div>

</div>

</body>
</html>
"""

workspace_dir = r"c:\Users\nasee\OneDrive - AHU\Documents\GitHub\EVENTIFY-PROJECT"
html_path = os.path.join(workspace_dir, "نموذج_الخطة_التربوية_الفردية_الشاملة.html")
pdf_path = os.path.join(workspace_dir, "نموذج_الخطة_التربوية_الفردية_الشاملة.pdf")

with open(html_path, "w", encoding="utf-8") as f:
    f.write(html_content)

print("HTML template written successfully to:", html_path)

# Convert to PDF using Chrome or Edge
browser_exec = None
candidates = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
]
for c in candidates:
    if os.path.exists(c):
        browser_exec = c
        break

if browser_exec:
    print("Found browser:", browser_exec)
    cmd = [
        browser_exec,
        "--headless",
        "--disable-gpu",
        "--no-pdf-header-footer",
        f"--print-to-pdf={pdf_path}",
        html_path
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if os.path.exists(pdf_path):
        print("PDF generated successfully! Size:", os.path.getsize(pdf_path), "bytes")
    else:
        print("PDF creation failed:", res.stderr)
else:
    print("No browser found for PDF conversion.")

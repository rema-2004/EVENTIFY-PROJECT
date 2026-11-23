import sqlite3
import logging
from pathlib import Path
from typing import List, Dict, Any
from app.config import settings, BASE_DIR

logger = logging.getLogger("db_sync")

# Path to Laravel SQLite database
LARAVEL_SQLITE_PATH = BASE_DIR.parent / "database" / "database.sqlite"

def get_db_connection():
    LARAVEL_SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(LARAVEL_SQLITE_PATH))
    conn.row_factory = sqlite3.Row
    return conn

def init_laravel_database():
    """Ensures tables exist in Laravel's SQLite database so both Laravel and AI Agent can share them."""
    with get_db_connection() as conn:
        cursor = conn.cursor()
        
        # 1. Organizations table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS organizations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                slug TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                phone TEXT,
                logo TEXT,
                type TEXT DEFAULT 'Company',
                description TEXT,
                website TEXT,
                city TEXT,
                country TEXT,
                status TEXT DEFAULT 'approved',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # 2. Events table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                organization_id INTEGER,
                title TEXT NOT NULL,
                slug TEXT UNIQUE NOT NULL,
                description TEXT NOT NULL,
                type TEXT NOT NULL,
                location TEXT DEFAULT 'Online',
                requirements TEXT,
                capacity INTEGER,
                start_date TIMESTAMP,
                end_date TIMESTAMP,
                registration_deadline TIMESTAMP,
                status TEXT DEFAULT 'published',
                admin_notes TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
            )
        """)

        # 3. Competitions extension table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS competitions (
                id INTEGER PRIMARY KEY,
                prize TEXT,
                team_size TEXT,
                participation_type TEXT DEFAULT 'both',
                min_team_size INTEGER DEFAULT 1,
                max_team_size INTEGER DEFAULT 4,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (id) REFERENCES events(id) ON DELETE CASCADE
            )
        """)

        conn.commit()
        seed_events_if_empty(cursor, conn)

def seed_events_if_empty(cursor, conn):
    cursor.execute("SELECT COUNT(*) FROM events")
    count = cursor.fetchone()[0]
    if count > 0:
        return

    logger.info("Seeding initial real events into Laravel database...")
    
    # 1. Seed Organization
    cursor.execute("""
        INSERT INTO organizations (name, slug, email, password, type, city, country, status)
        VALUES ('TechGenius Labs', 'techgenius-labs', 'contact@techgenius.org', 'secret123', 'Company', 'Amman', 'Jordan', 'approved')
    """)
    org_id = cursor.lastrowid

    # 2. Seed Competitions & Workshops
    events_data = [
        {
            "title": "Global AI Innovation Challenge",
            "slug": "global-ai-innovation-challenge",
            "description": "هاكاثون تقني عالمي لمدة 48 ساعة يركز على بناء نماذج وتطبيقات عملية باستخدام الذكاء الاصطناعي التوليدي والتعلم الآلي.",
            "type": "competition",
            "location": "عن بُعد (عالمي)",
            "requirements": "بايثون (Python)، التعلم الآلي (Machine Learning)، هندسة الأوامر (Prompt Engineering)، React، والعمل الجماعي.",
            "capacity": 200,
            "prize": "$10,000 Prize Pool (جوائز نقدية للمراكز الثلاثة الأولى)",
            "team_size": "2-4 members",
            "part_type": "team",
            "min_team": 2,
            "max_team": 4,
        },
        {
            "title": "Smart Climate Hackathon",
            "slug": "smart-climate-hackathon",
            "description": "هاكاثون تكنولوجي لحلول الاستدامة وتغير المناخ والطاقة المتجددة وبناء مدن خضراء ذكية.",
            "type": "competition",
            "location": "هجين (عمان وعن بُعد)",
            "requirements": "إنترنت الأشياء (IoT)، بايثون (Python)، تحليل البيانات البيئية (Data Science)، تكنولوجيا خضراء.",
            "capacity": 150,
            "prize": "$25,000 Funding & Incubator Support",
            "team_size": "2-4 members",
            "part_type": "both",
            "min_team": 1,
            "max_team": 4,
        },
        {
            "title": "Cyber Sentinel CTF",
            "slug": "cyber-sentinel-ctf",
            "description": "تحدي أمن سيبراني فردي تنافسي (Capture The Flag) لاختبار مهارات الأمن الهجومي والهندسة العكسية.",
            "type": "competition",
            "location": "عن بُعد (أونلاين)",
            "requirements": "أنظمة لينكس (Linux)، اختبار الاختراق (Penetration Testing)، الهندسة العكسية (Reverse Engineering)، التشفير.",
            "capacity": 300,
            "prize": "$5,000 Cash + Professional Certifications",
            "team_size": "Solo Only",
            "part_type": "solo",
            "min_team": 1,
            "max_team": 1,
        },
        {
            "title": "DevOps & Cloud Native Masterclass",
            "slug": "devops-cloud-native-masterclass",
            "description": "ورشة عمل تدريبية مكثفة تغطي أساسيات الحوسبة السحابية و Docker و Kubernetes و CI/CD Pipelines.",
            "type": "workshop",
            "location": "أونلاين (Live Stream)",
            "requirements": "أساسيات سطر الأوامر Linux، وتجربة بسيطة في تطوير البرمجيات.",
            "capacity": 100,
            "prize": "شهادة إتمام معتمدة (Verified Certificate)",
            "team_size": None,
            "part_type": None,
            "min_team": None,
            "max_team": None,
        },
        {
            "title": "Frontend Wizards: Modern React 19 Workshop",
            "slug": "frontend-wizards-react-19",
            "description": "ورشة عمل تطبيقية لبناء واجهات ويب تفاعلية متقدمة باستخدام React 19 و Tailwind CSS وتقنيات الـ SPA الحديثة.",
            "type": "workshop",
            "location": "عمان - مجمع الملك حسين للأعمال",
            "requirements": "جافاسكربت الحديثة (Modern JS ES6+)، وأساسيات HTML و CSS.",
            "capacity": 60,
            "prize": "شهادة تدريب معتمدة + مشاريع للملف الشخصي",
            "team_size": None,
            "part_type": None,
            "min_team": None,
            "max_team": None,
        }
    ]

    for ev in events_data:
        cursor.execute("""
            INSERT INTO events (organization_id, title, slug, description, type, location, requirements, capacity, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published')
        """, (org_id, ev["title"], ev["slug"], ev["description"], ev["type"], ev["location"], ev["requirements"], ev["capacity"]))
        
        event_id = cursor.lastrowid
        
        if ev["type"] == "competition":
            cursor.execute("""
                INSERT INTO competitions (id, prize, team_size, participation_type, min_team_size, max_team_size)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (event_id, ev["prize"], ev["team_size"], ev["part_type"], ev["min_team"], ev["max_team"]))

    conn.commit()
    logger.info("Laravel SQLite database successfully seeded with live events!")

def _fetch_live_events_from_mysql() -> List[Dict[str, Any]]:
    """Fetches published events from MySQL (used in Docker / MySQL environments)."""
    import pymysql
    conn = pymysql.connect(
        host=settings.DB_HOST,
        port=settings.DB_PORT,
        user=settings.DB_USERNAME,
        password=settings.DB_PASSWORD,
        database=settings.DB_DATABASE,
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=3,
    )
    try:
        with conn.cursor() as cursor:
            cursor.execute("""
                SELECT
                    e.id, e.title, e.slug, e.description, e.type, e.location, e.requirements, e.capacity,
                    c.prize, c.team_size, c.participation_type, c.min_team_size, c.max_team_size,
                    o.name as org_name
                FROM events e
                LEFT JOIN competitions c ON e.id = c.id
                LEFT JOIN organizations o ON e.organization_id = o.id
                WHERE e.status = 'published'
                ORDER BY e.id DESC
            """)
            return list(cursor.fetchall())
    finally:
        conn.close()


def fetch_live_events_from_db() -> List[Dict[str, Any]]:
    """Fetches real-time events from MySQL when configured, falling back cleanly to SQLite."""
    if settings.DB_CONNECTION.lower() == "mysql":
        try:
            mysql_events = _fetch_live_events_from_mysql()
            if mysql_events:
                logger.info(f"Loaded {len(mysql_events)} live events from MySQL ({settings.DB_HOST}:{settings.DB_PORT}/{settings.DB_DATABASE}).")
                return mysql_events
        except Exception as e:
            logger.warning(f"MySQL sync unavailable ({e}); falling back to local SQLite.")

    init_laravel_database()
    with get_db_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT 
                e.id, e.title, e.slug, e.description, e.type, e.location, e.requirements, e.capacity,
                c.prize, c.team_size, c.participation_type, c.min_team_size, c.max_team_size,
                o.name as org_name
            FROM events e
            LEFT JOIN competitions c ON e.id = c.id
            LEFT JOIN organizations o ON e.organization_id = o.id
            WHERE e.status = 'published'
            ORDER BY e.id DESC
        """)
        rows = cursor.fetchall()
        
        events = []
        for r in rows:
            events.append(dict(r))
        return events

def sync_rag_with_live_database():
    """Syncs the RAG vector engine directly with events from the Laravel database."""
    from app.rag.engine import rag_engine
    live_events = fetch_live_events_from_db()
    
    synced_count = 0
    for ev in live_events:
        content = (
            f"الفعالية: {ev['title']} (الفئة: {ev['type']}). المنظم: {ev.get('org_name', 'Eventify Partner')}. "
            f"الوصف: {ev['description']} "
            f"المكان: {ev['location']}. "
            f"المتطلبات والمهارات: {ev['requirements']}. "
            + (f"الجوائز والتكريم: {ev['prize']}. نظام الفرق: {ev['team_size']}." if ev.get('prize') else "")
        )
        
        # Extract skills as list
        req = ev.get('requirements') or ''
        skills = [s.strip() for s in req.replace('،', ',').split(',') if s.strip()]

        rag_engine.add_document(
            doc_id=f"db-event-{ev['id']}",
            title=ev['title'],
            content=content,
            category=ev['type'],
            metadata={
                "db_id": ev['id'],
                "slug": ev['slug'],
                "type": ev['type'],
                "remote": "عن بُعد" in (ev.get('location') or ''),
                "prize": ev.get('prize') or "شهادة إتمام معتمدة",
                "skills": skills
            }
        )
        synced_count += 1
        
    logger.info(f"Live DB Sync completed: {synced_count} events indexed from Laravel database into RAG.")
    return synced_count

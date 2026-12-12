// Page buttons for admin lists (same look as the users table: .pagination in admin.css).
// Renders nothing when everything fits on one page.
export default function AdminPager({ page, totalPages, onChange, ar }) {
    if (totalPages <= 1) return null
    return (
        <div className="pagination" role="navigation" aria-label={ar ? 'صفحات القائمة' : 'List pages'}>
            <button type="button" disabled={page === 1} onClick={() => onChange(page - 1)}>
                {ar ? 'السابق' : 'Prev'}
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button key={p} type="button" aria-current={p === page} onClick={() => onChange(p)}>
                    {p}
                </button>
            ))}
            <button type="button" disabled={page === totalPages} onClick={() => onChange(page + 1)}>
                {ar ? 'التالي' : 'Next'}
            </button>
        </div>
    )
}

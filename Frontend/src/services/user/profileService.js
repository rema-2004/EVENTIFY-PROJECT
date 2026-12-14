// Student profile, account settings and profile files — ProfileController, ProfileFilesController
import { http, fileForm, downloadBlob } from '../http.js'

export const profileService = {
    // ── Profile & account ─────────────────────────────────────
    update: (data) => http.patch('/profile', data),                      // PATCH /profile (also the email change, with current_password)
    changePassword: (data) => http.patch('/password', data),             // PATCH /password
    // Delete my own account — { password, confirmation: 'حذف حسابي' | 'DELETE', reason? }.
    // Deactivates now, deletes for good after the grace days (signing in cancels it).
    deleteAccount: (data) => http.delete('/profile', { body: data }),    // DELETE /profile

    // ── Photo & cover (field "image") ─────────────────────────
    uploadAvatar: (file) => http.post('/profile/avatar', fileForm('image', file)), // POST   /profile/avatar
    deleteAvatar: () => http.delete('/profile/avatar'),                            // DELETE /profile/avatar
    uploadCover: (file) => http.post('/profile/cover', fileForm('image', file)),   // POST   /profile/cover
    deleteCover: () => http.delete('/profile/cover'),                              // DELETE /profile/cover

    // ── CV (field "cv") ───────────────────────────────────────
    uploadCv: (file) => http.post('/profile/cv', fileForm('cv', file)),  // POST   /profile/cv
    downloadCv: () => downloadBlob('/profile/cv'),                       // GET    /profile/cv (file)
    deleteCv: () => http.delete('/profile/cv'),                          // DELETE /profile/cv
}

// Student profile + profile files — ProfileController, ProfileFilesController
import { http, fileForm, downloadBlob } from '../http.js'

export const profileService = {
    update: (data) => http.patch('/profile', data),
    changePassword: (data) => http.patch('/password', data),
    // Delete my own account — DELETE /profile { current_password, reason? }.
    // Requested from the backend: deactivate now, delete for good after 14 days
    // (signing in cancels it), cancel upcoming registrations, leave teams, email the date.
    deleteAccount: (data) => http.delete('/profile', { body: data }),

    uploadAvatar: (file) => http.post('/profile/avatar', fileForm('image', file)),
    deleteAvatar: () => http.delete('/profile/avatar'),

    uploadCover: (file) => http.post('/profile/cover', fileForm('image', file)),
    deleteCover: () => http.delete('/profile/cover'),

    uploadCv: (file) => http.post('/profile/cv', fileForm('cv', file)),
    downloadCv: () => downloadBlob('/profile/cv'),
    deleteCv: () => http.delete('/profile/cv'),
}

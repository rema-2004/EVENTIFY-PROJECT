// Organization profile + license — Organization\ProfileController, OrgFilesController
import { http, fileForm, downloadBlob } from '../http.js'

export const profileService = {
    updateProfile: (data) => http.patch('/org/profile', data),
    changePassword: (data) => http.patch('/org/password', data),
    uploadLogo: (file) => http.post('/org/profile/logo', fileForm('image', file)),
    deleteLogo: () => http.delete('/org/profile/logo'),
    uploadLicense: (file) => http.post('/org/profile/license', fileForm('license', file)),
    downloadLicense: () => downloadBlob('/org/profile/license'),
}

// Public API untuk Modul Users
// HANYA mengekspos Business Logic (Service), BUKAN manipulasi DB (Repository)
export { getUserByEmail, getUserById, createNewUser } from './service/user.service';

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { RegisterPage } from './pages/RegisterPage';
import { LoginPage } from './pages/LoginPage';
import { ClassSelectionPage } from './pages/ClassSelectionPage';
import { ClassroomDashboardPage } from './pages/ClassroomDashboardPage';
import { OverallDashboardPage } from './pages/OverallDashboardPage';
import { StudentPortalPage } from './pages/StudentPortalPage';
import { TeacherPortalPage } from './pages/TeacherPortalPage';
import { TeachersDirectoryPage } from './pages/TeachersDirectoryPage';
import { AdminPortalPage } from './pages/AdminPortalPage';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/classes" element={<ClassSelectionPage />} />
            <Route path="/overall" element={<OverallDashboardPage />} />
            <Route path="/classrooms/:slug/:section?" element={<ClassroomDashboardPage />} />
            <Route path="/teachers" element={<TeachersDirectoryPage />} />
            <Route path="/student" element={<StudentPortalPage />} />
            <Route path="/teacher" element={<TeacherPortalPage />} />
            <Route path="/admin" element={<AdminPortalPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AppProvider>
  );
}

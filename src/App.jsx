import {
  NotificationCenter, SideMenuOverlay, SideMenu, TopBar, BottomNav, LegalModal, AuthModal,
  CompareBar, CompareModal, CheckoutModal, BarcodeReaderModal, ProductDetailModal, RefundSuccessModal,
} from './components/shell.js';
import FloatingControls from './components/FloatingControls.jsx';
import UpdatePrompt from './components/UpdatePrompt.jsx';
import MainContent from './components/MainContent.jsx';

// Same order as the original document body.
export default function App() {
  return (
    <>
      <NotificationCenter />
      <SideMenuOverlay />
      <SideMenu />
      <TopBar />
      <MainContent />
      <BottomNav />
      <LegalModal />
      <AuthModal />
      <CompareBar />
      <CompareModal />
      <CheckoutModal />
      <BarcodeReaderModal />
      <ProductDetailModal />
      <RefundSuccessModal />
      <FloatingControls />
      <UpdatePrompt />
    </>
  );
}

import HomePage from './pages/HomePage.jsx';
import SearchPage from './pages/SearchPage.jsx';
import WishlistPage from './pages/WishlistPage.jsx';
import CartPage from './pages/CartPage.jsx';
import DealsPage from './pages/DealsPage.jsx';
import ReturnsPage from './pages/ReturnsPage.jsx';
import AboutPage from './pages/AboutPage.jsx';
import ContactPage from './pages/ContactPage.jsx';

// <main class="main-content"> with all pages, in original order
export default function MainContent() {
  return (
    <main className="main-content">
      <HomePage />
      <SearchPage />
      <WishlistPage />
      <CartPage />
      <DealsPage />
      <ReturnsPage />
      <AboutPage />
      <ContactPage />
    </main>
  );
}

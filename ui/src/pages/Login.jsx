import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, LogIn, Github, Chrome, Factory } from 'lucide-react';
import './Auth.css';

import { useToast } from '../components/Shared/Toast';
import api from '../api/client';

const Login = () => {
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { showToast, ToastContainer } = useToast();

    const handleLogin = async (e) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const data = await api.login({ email, password });
            
            // Store user info and token
            const userData = {
                id: data.user.id,
                email: data.user.email,
                name: data.user.name, 
                role: data.user.role || 'User',
                avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(data.user.name)}&background=random`
            };
            
            localStorage.setItem('factoryops_user', JSON.stringify(userData));
            localStorage.setItem('factoryops_token', data.access_token);
            
            showToast(`Welcome back, ${userData.name}!`, 'success');

            setTimeout(() => {
                navigate('/dashboard');
            }, 1000);

        } catch (error) {
            console.error('Login failed:', error);
            showToast('Invalid credentials or server error', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleLogin = () => {
        showToast('Social login is currently disabled', 'info');
    };

    const handleGithubLogin = () => {
        showToast('Social login is currently disabled', 'info');
    };

    return (
        <div className="auth-page-container">
            <ToastContainer />
            <motion.div
                initial={{ x: -100, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className="auth-side-branding"
            >
                <div className="auth-brand-content">
                    <div className="auth-brand-logo">
                        <Factory size={32} />
                    </div>
                    <div className="auth-brand-title">FactoryOps</div>
                    <h1>Intelligence <br />at Scale.</h1>
                    <p>
                        Welcome to the next generation of industrial operations.
                        Monitor, automate, and optimize your entire factory floor
                        with real-time precision.
                    </p>
                </div>
            </motion.div>

            <div className="auth-side-form">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5, delay: 0.2 }}
                    className="auth-card"
                >
                    <div className="auth-header">
                        <h1>Welcome Back</h1>
                        <p>Enter your credentials to access the hub</p>
                    </div>

                    <form className="auth-form" onSubmit={handleLogin}>
                        <div className="auth-input-group">
                            <label>Email Address</label>
                            <div className="auth-input-wrapper">
                                <Mail className="input-icon" size={18} />
                                <input
                                    type="email"
                                    className="auth-input"
                                    placeholder="name@company.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <div className="auth-input-group">
                            <label>Password</label>
                            <div className="auth-input-wrapper">
                                <Lock className="input-icon" size={18} />
                                <input
                                    type="password"
                                    className="auth-input"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <div className="auth-options">
                            <label className="remember-me">
                                <input type="checkbox" />
                                <span>Remember for 30 days</span>
                            </label>
                            <a href="#" className="auth-link">Forgot password?</a>
                        </div>

                        <button
                            type="submit"
                            className="btn-auth"
                            disabled={isLoading}
                        >
                            {isLoading ? 'AUTHENTICATING...' : 'ACCESS DASHBOARD'}
                        </button>
                    </form>

                    <div className="auth-divider">Or continue with</div>

                    <div className="social-auth-grid">
                        <button 
                            type="button"
                            className="social-btn"
                            onClick={handleGoogleLogin}
                            disabled={isLoading}
                        >
                            <Chrome size={18} />
                            Google
                        </button>
                        <button 
                            type="button"
                            className="social-btn"
                            onClick={handleGithubLogin}
                            disabled={isLoading}
                        >
                            <Github size={18} />
                            GitHub
                        </button>
                    </div>

                    <div className="auth-footer">
                        Don't have an account? <Link to="/signup" className="auth-link">Create one now</Link>
                    </div>
                </motion.div>
            </div>
        </div>
    );
};

export default Login;

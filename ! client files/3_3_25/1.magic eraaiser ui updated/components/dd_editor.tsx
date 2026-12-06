import React, { useState, useEffect } from 'react';
import { Download, ArrowLeft } from 'lucide-react';

const ColorizationEditor = ({ initialImage, onReset }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [currentImage, setCurrentImage] = useState(null);
    const [colorizedImage, setColorizedImage] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        setCurrentImage(initialImage);
    }, [initialImage]);

    const handleColorize = async () => {
        try {
            setIsLoading(true);
            setError(null);

            // Convert base64 to blob
            const response = await fetch(currentImage);
            const blob = await response.blob();

            // Create form data
            const formData = new FormData();
            formData.append('file', blob, 'image.png');

            // Send to backend
            const apiResponse = await fetch('http://localhost:8000/colorize', {
                method: 'POST',
                body: formData,
            });

            if (!apiResponse.ok) {
                throw new Error('Colorization failed');
            }

            const colorizedBlob = await apiResponse.blob();
            const colorizedUrl = URL.createObjectURL(colorizedBlob);
            setColorizedImage(colorizedUrl);

        } catch (err) {
            setError(err.message);
            console.error('Error during colorization:', err);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-white">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-4 border-b">
                <button 
                    onClick={onReset}
                    className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                </button>
                <h1 className="text-2xl font-semibold">Image Colorization</h1>
                <div className="w-24"></div>
            </div>

            {/* Main Content */}
            <div className="flex h-[calc(100vh-72px)]">
                {/* Left panel - Images */}
                <div className="flex-1 p-4 overflow-auto">
                    <div className="space-y-6">
                        {/* Original Image */}
                        <div className="border rounded-lg p-4">
                            <h2 className="text-lg font-medium mb-2">Original Image</h2>
                            {currentImage && (
                                <img 
                                    src={currentImage} 
                                    alt="Original" 
                                    className="max-w-full h-auto"
                                />
                            )}
                        </div>

                        {/* Colorized Image */}
                        {colorizedImage && (
                            <div className="border rounded-lg p-4">
                                <h2 className="text-lg font-medium mb-2">Colorized Image</h2>
                                <img 
                                    src={colorizedImage} 
                                    alt="Colorized" 
                                    className="max-w-full h-auto"
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* Right panel - Controls */}
                <div className="w-80 border-l p-4 overflow-y-auto">
                    <div className="space-y-6">
                        {/* Error Display */}
                        {error && (
                            <div className="bg-red-50 text-red-500 p-3 rounded">
                                {error}
                            </div>
                        )}

                        {/* Action Buttons */}
                        <div className="space-y-2">
                            <button
                                onClick={handleColorize}
                                disabled={isLoading || !currentImage}
                                className="w-full px-4 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830] disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                            >
                                {isLoading ? 'Processing...' : 'Colorize Image'}
                            </button>
                            
                            {colorizedImage && (
                                <button
                                    onClick={() => {
                                        const link = document.createElement('a');
                                        link.href = colorizedImage;
                                        link.download = `colorized-${Date.now()}.png`;
                                        link.click();
                                    }}
                                    className="w-full px-4 py-2 bg-white border border-gray-200 rounded hover:bg-gray-50 flex items-center justify-center gap-2"
                                >
                                    <Download className="w-4 h-4" />
                                    Download Result
                                </button>
                            )}
                        </div>

                        {/* Information Section */}
                        <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                            <h3 className="font-medium mb-2">About Colorization</h3>
                            <p className="text-sm text-gray-600">
                                This tool uses advanced AI to add realistic colors to black and white images.
                                For best results, use clear grayscale images with good contrast.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ColorizationEditor;
import React, { useState, useCallback } from 'react';
import { Upload } from 'lucide-react';

const ImageUploader = ({ onImageUpload }) => {
    const [isDragging, setIsDragging] = useState(false);

    const handleDrag = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
    }, []);

    const handleDragIn = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
    }, []);

    const handleDragOut = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
    }, []);

    const handleDrop = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);

        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
            handleFiles(files[0]);
        }
    }, []);

    const handleFiles = (file) => {
        if (file && file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = (e) => {
                onImageUpload(e.target.result);
            };
            reader.readAsDataURL(file);
        }
    };

    return (
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-120px)]">
            <div
                className={`relative w-96 h-96 border-2 border-dashed rounded-lg flex flex-col items-center justify-center gap-4 transition-colors ${isDragging ? 'border-[#abf134] bg-[#abf134]/10' : 'border-gray-300'
                    }`}
                onDragEnter={handleDragIn}
                onDragLeave={handleDragOut}
                onDragOver={handleDrag}
                onDrop={handleDrop}
            >
                <Upload className="w-12 h-12 text-gray-400" />
                <div className="text-center">
                    <p className="text-lg mb-2">Drop your image here</p>
                    <p className="text-sm text-gray-500">or</p>
                    <label className="mt-2 inline-block">
                        <span className="px-4 py-2 bg-[#abf134] text-black rounded cursor-pointer hover:bg-[#9ed830]">
                            Choose File
                        </span>
                        <input
                            type="file"
                            className="hidden"
                            accept="image/*"
                            onChange={(e) => {
                                if (e.target.files && e.target.files[0]) {
                                    handleFiles(e.target.files[0]);
                                }
                            }}
                        />
                    </label>
                </div>
            </div>
            <div className="mt-8 text-center text-sm text-gray-500">
                <p>Supported formats: PNG, JPEG</p>
                <p>Max file size: 10MB</p>
            </div>
        </div>
    );
};

export default ImageUploader;
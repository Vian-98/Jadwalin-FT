<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RoomSlotUpdateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'reserved_for_jurusan_id' => ['sometimes', 'nullable', 'integer', 'exists:jurusan,id'],
            'status' => ['sometimes', Rule::in(['tersedia', 'ditutup'])],
        ];
    }
}

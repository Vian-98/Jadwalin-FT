<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreBookingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'room_slot_ids' => ['required', 'array', 'min:1', 'max:14'],
            'room_slot_ids.*' => ['integer', 'exists:room_slots,id'],
            'prodi_id' => ['nullable', 'integer', 'exists:prodi,id'],
            'nama_kegiatan' => ['required', 'string', 'max:255'],
            'nama_dosen' => ['nullable', 'string', 'max:255'],
            'keterangan' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
